"""API REST para el sistema de pedidos. Las claves siguen la convención del repositorio."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import re
from typing import Literal
from uuid import uuid4

from couchbase.exceptions import (
    CasMismatchException,
    CouchbaseException,
    DocumentExistsException,
    DocumentNotFoundException,
    TransactionCommitAmbiguous,
    TransactionExpired,
    TransactionFailed,
)
from couchbase.n1ql import QueryScanConsistency
from couchbase.options import QueryOptions
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from db import obtener_cluster, obtener_coleccion, obtener_scope

app = FastAPI(
    title="API Ecommerce Couchbase",
    description="Gestión de clientes, productos, pedidos, pagos y envíos",
    version="1.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)

ESTADOS = ("pendiente", "pagado", "preparado", "enviado", "entregado")


def ahora():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def obtener(nombre: str, clave: str):
    try:
        resultado = obtener_coleccion(nombre).get(clave)
        return resultado.content_as[dict], resultado.cas
    except DocumentNotFoundException:
        raise HTTPException(404, f"Documento no encontrado: {clave}")
    except CouchbaseException:
        raise HTTPException(503, "No fue posible leer Couchbase")


def insertar(nombre: str, clave: str, documento: dict):
    try:
        obtener_coleccion(nombre).insert(clave, documento)
    except DocumentExistsException:
        raise HTTPException(409, f"Ya existe: {clave}")
    except CouchbaseException:
        raise HTTPException(503, "No fue posible guardar en Couchbase")
    return documento


def reemplazar(nombre: str, clave: str, documento: dict, cas: int):
    try:
        obtener_coleccion(nombre).replace(clave, documento, cas=cas)
    except CasMismatchException:
        raise HTTPException(409, "Documento modificado por otro usuario; actualiza y reintenta")
    except DocumentNotFoundException:
        raise HTTPException(404, f"Documento no encontrado: {clave}")
    except CouchbaseException:
        raise HTTPException(503, "No fue posible actualizar Couchbase")
    return documento


def buscar(sql: str, params: dict):
    try:
        return [fila for fila in obtener_scope().query(
            sql, QueryOptions(
                named_parameters=params,
                scan_consistency=QueryScanConsistency.REQUEST_PLUS,
            )
        )]
    except CouchbaseException:
        raise HTTPException(
            503, "Consulta SQL++ no disponible. Verifica el servicio Query y los índices."
        )


class EntradaBase(BaseModel):
    """Normaliza texto y evita aceptar campos desconocidos o tipos coercionados."""
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", strict=True)


# Enteros que pueden representarse exactamente también en JavaScript.
MAX_ENTERO_SEGURO = 2**53 - 1


class ClienteEntrada(EntradaBase):
    nombre: str = Field(min_length=2, max_length=120)
    email: EmailStr = Field(max_length=200)
    telefono: str = Field(default="", max_length=40)
    direccion: str = Field(default="", max_length=300)
    activo: bool = True

    @field_validator("telefono")
    @classmethod
    def validar_telefono(cls, valor: str) -> str:
        if valor and (
            not re.fullmatch(r"\+?[0-9(). -]+", valor)
            or not 5 <= sum(c.isascii() and c.isdigit() for c in valor) <= 15
        ):
            raise ValueError("Teléfono inválido: usa entre 5 y 15 dígitos y separadores habituales")
        return valor


class ProductoEntrada(EntradaBase):
    nombre: str = Field(min_length=2, max_length=150)
    categoria: str = Field(default="General", min_length=1, max_length=100)
    descripcion: str = Field(default="", max_length=1000)
    # Límite amplio del prototipo para mantener subtotales finitos.
    precio: float = Field(ge=0, le=1_000_000_000_000, allow_inf_nan=False)
    stock: int = Field(ge=0, le=MAX_ENTERO_SEGURO)
    moneda: Literal["PEN", "USD", "EUR"] = "PEN"
    activo: bool = True

    @field_validator("moneda", mode="before")
    @classmethod
    def normalizar_moneda(cls, valor):
        return valor.strip().upper() if isinstance(valor, str) else valor


class ProductoActualizacion(ProductoEntrada):
    version: int = Field(ge=0, strict=True)


class ItemEntrada(EntradaBase):
    producto_id: str = Field(min_length=1, max_length=100)
    cantidad: int = Field(gt=0, le=MAX_ENTERO_SEGURO)


class PedidoEntrada(EntradaBase):
    cliente_id: str = Field(min_length=1, max_length=100)
    items: list[ItemEntrada] = Field(min_length=1)
    direccion_envio: str = Field(default="", max_length=300)


class PagoEntrada(EntradaBase):
    metodo: str = Field(min_length=2, max_length=80)
    transaccion_id: str = Field(min_length=2, max_length=150)


class EnvioEntrada(EntradaBase):
    direccion: str = Field(min_length=2, max_length=300)
    courier: str = Field(min_length=2, max_length=120)
    tracking: str = Field(min_length=2, max_length=150)


class EstadoEntrada(EntradaBase):
    # El endpoint conserva su validación de estados y transiciones (400/409).
    estado: str = Field(min_length=1, max_length=40)


@app.exception_handler(RequestValidationError)
async def error_validacion(_request, exc: RequestValidationError):
    # No devolver valores de entrada (pueden contener NaN/Infinity o datos privados).
    # Se conserva el formato detail que utiliza CommerceFlow.
    errores = [
        {"loc": list(error["loc"]), "msg": error["msg"], "type": error["type"]}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errores})


class ErrorHTTP(BaseModel):
    """Formato de las respuestas de error HTTPException del backend."""
    detail: str


def respuestas_error(descripciones: dict[int, str]) -> dict:
    """Declara errores existentes en OpenAPI sin cambiar su tratamiento."""
    return {
        codigo: {"model": ErrorHTTP, "description": descripcion}
        for codigo, descripcion in descripciones.items()
    }


@app.get("/")
def inicio():
    return {"mensaje": "API Ecommerce Couchbase funcionando", "version": "1.1.0"}


@app.get(
    "/salud",
    responses=respuestas_error({
        503: "Couchbase o servicio Query no disponible.",
    }),
)
def salud():
    """Comprueba las colecciones KV y la disponibilidad del servicio Query."""
    try:
        for nombre in ("clientes", "productos", "pedidos"):
            # Comprobar acceso KV sin crear ni modificar documentos.
            obtener_coleccion(nombre).exists(
                "__healthcheck__", timeout=timedelta(seconds=3)
            )
        filas = list(obtener_scope().query(
            "SELECT RAW 1",
            QueryOptions(timeout=timedelta(seconds=3)),
        ))
        if filas != [1]:
            raise HTTPException(503, "El servicio Query no respondió correctamente")
    except (CouchbaseException, KeyError):
        raise HTTPException(503, "Couchbase no disponible")
    return {"estado": "OK", "servicio": "FastAPI", "couchbase": "OK"}


@app.get(
    "/clientes",
    responses=respuestas_error({
        503: "Consulta SQL++ no disponible.",
    }),
)
def listar_clientes(
    limite: int = Query(20, ge=1, le=100),
    desplazamiento: int = Query(0, ge=0),
):
    return buscar(
        "SELECT c.* FROM clientes c ORDER BY c.cliente_id ASC "
        "LIMIT $limite OFFSET $desplazamiento",
        {"limite": limite, "desplazamiento": desplazamiento},
    )


@app.get(
    "/clientes/{cliente_id}",
    responses=respuestas_error({
        404: "Cliente no encontrado.",
        503: "No fue posible leer Couchbase.",
    }),
)
def consultar_cliente(cliente_id: str):
    return obtener("clientes", f"cliente::{cliente_id}")[0]


@app.post(
    "/clientes", status_code=201,
    responses=respuestas_error({
        409: "El identificador del cliente ya existe.",
        503: "No fue posible guardar el cliente.",
    }),
)
def crear_cliente(datos: ClienteEntrada):
    cliente_id = f"CLI-{uuid4().hex[:10].upper()}"
    doc = {"tipo": "cliente", "cliente_id": cliente_id,
           **datos.model_dump(), "fecha_registro": ahora()}
    return insertar("clientes", f"cliente::{cliente_id}", doc)


@app.put(
    "/clientes/{cliente_id}",
    responses=respuestas_error({
        404: "Cliente no encontrado.",
        409: "El cliente fue modificado concurrentemente.",
        503: "No fue posible leer o actualizar el cliente.",
    }),
)
def actualizar_cliente(cliente_id: str, datos: ClienteEntrada):
    clave = f"cliente::{cliente_id}"
    doc, cas = obtener("clientes", clave)
    doc.update(datos.model_dump())
    return reemplazar("clientes", clave, doc, cas)


@app.delete(
    "/clientes/{cliente_id}",
    responses=respuestas_error({
        404: "Cliente no encontrado.",
        409: "El cliente fue modificado concurrentemente.",
        503: "No fue posible leer o eliminar el cliente.",
    }),
)
def eliminar_cliente(cliente_id: str):
    clave = f"cliente::{cliente_id}"
    # Las referencias de pedidos existentes no se eliminan en cascada.
    _, cas = obtener("clientes", clave)
    try:
        obtener_coleccion("clientes").remove(clave, cas=cas)
    except CasMismatchException:
        raise HTTPException(409, "El cliente cambió; vuelve a intentarlo")
    except CouchbaseException:
        raise HTTPException(503, "No fue posible eliminar el cliente")
    return {"eliminado": cliente_id}


def producto_con_version(doc: dict):
    # Compatibilidad con documentos anteriores a ERR-003, sin migración masiva.
    return {**doc, "version": doc.get("version", 0)}


@app.get(
    "/productos",
    responses=respuestas_error({
        503: "Consulta SQL++ no disponible.",
    }),
)
def listar_productos(
    limite: int = Query(20, ge=1, le=100),
    desplazamiento: int = Query(0, ge=0),
):
    return [producto_con_version(p) for p in buscar(
        "SELECT p.* FROM productos p ORDER BY p.producto_id ASC "
        "LIMIT $limite OFFSET $desplazamiento",
        {"limite": limite, "desplazamiento": desplazamiento},
    )]


@app.get(
    "/productos/{producto_id}",
    responses=respuestas_error({
        404: "Producto no encontrado.",
        503: "No fue posible leer Couchbase.",
    }),
)
def consultar_producto(producto_id: str):
    return producto_con_version(obtener("productos", f"producto::{producto_id}")[0])


@app.post(
    "/productos", status_code=201,
    responses=respuestas_error({
        409: "El identificador del producto ya existe.",
        503: "No fue posible guardar el producto.",
    }),
)
def crear_producto(datos: ProductoEntrada):
    producto_id = f"PROD-{uuid4().hex[:10].upper()}"
    doc = {"tipo": "producto", "producto_id": producto_id,
           **datos.model_dump(), "version": 0}
    return insertar("productos", f"producto::{producto_id}", doc)


def mutar_producto(producto_id: str, version: int, cambios: dict | None):
    """Comprueba la versión del cliente y escribe dentro de la misma transacción."""
    clave = f"producto::{producto_id}"
    respuesta = None
    rechazo = None

    def transaccion(ctx):
        nonlocal respuesta, rechazo
        respuesta = None
        rechazo = None
        try:
            resultado = ctx.get(productos, clave)
            doc = resultado.content_as[dict]
            version_actual = doc.get("version", 0)
            if version != version_actual:
                raise HTTPException(409, "Producto modificado; actualiza los datos y reintenta")
            if cambios is None:
                ctx.remove(resultado)
                respuesta = {"eliminado": producto_id}
            else:
                doc.update(cambios)
                doc["version"] = version_actual + 1
                ctx.replace(resultado, doc)
                respuesta = doc
        except DocumentNotFoundException as exc:
            rechazo = HTTPException(404, f"Documento no encontrado: {clave}")
            raise rechazo from exc
        except HTTPException as exc:
            rechazo = exc
            raise

    try:
        cluster = obtener_cluster()
        productos = obtener_coleccion("productos")
        cluster.transactions.run(transaccion)
    except TransactionCommitAmbiguous as exc:
        raise HTTPException(503, f"Confirmación incierta del producto {producto_id}; consulta su estado antes de reintentar") from exc
    except TransactionExpired as exc:
        raise HTTPException(503, "La transacción agotó el tiempo de espera") from exc
    except TransactionFailed as exc:
        if rechazo is not None:
            raise rechazo from exc
        if isinstance(exc.inner_cause, DocumentNotFoundException):
            raise HTTPException(404, f"Documento no encontrado: {clave}") from exc
        raise HTTPException(503, "No fue posible completar la transacción del producto") from exc
    except CouchbaseException as exc:
        raise HTTPException(503, "No fue posible realizar la operación en Couchbase") from exc

    return respuesta


@app.put(
    "/productos/{producto_id}",
    responses=respuestas_error({
        404: "Producto no encontrado.",
        409: "La versión del producto ya no coincide.",
        503: "Transacción no disponible, expirada o de confirmación incierta; consulta el producto antes de reintentar.",
    }),
)
def actualizar_producto(producto_id: str, datos: ProductoActualizacion):
    return mutar_producto(producto_id, datos.version, datos.model_dump(exclude={"version"}))


@app.delete(
    "/productos/{producto_id}",
    responses=respuestas_error({
        404: "Producto no encontrado.",
        409: "La versión del producto ya no coincide.",
        503: "Transacción no disponible, expirada o de confirmación incierta; consulta el producto antes de reintentar.",
    }),
)
def eliminar_producto(producto_id: str, version: int = Query(..., ge=0)):
    return mutar_producto(producto_id, version, None)


def normalizar_fecha(valor: str, campo: str) -> datetime:
    try:
        fecha = datetime.fromisoformat(valor)

        if fecha.utcoffset() is None:
            raise ValueError("Zona horaria requerida")

        return fecha.astimezone(timezone.utc)

    except (ValueError, OverflowError):
        raise HTTPException(
            status_code=400,
            detail=f"{campo} debe ser una fecha ISO 8601 válida con zona horaria"
        )


@app.get(
    "/pedidos",
    responses=respuestas_error({
        400: "Fecha inválida, sin zona horaria o intervalo invertido.",
        503: "Consulta SQL++ no disponible.",
    }),
)
def listar_pedidos(
    cliente_id: str | None = None,
    estado: str | None = None,
    fecha_desde: str | None = None,
    fecha_hasta: str | None = None,
    limite: int = Query(20, ge=1, le=100),
    desplazamiento: int = Query(0, ge=0),
):
    desde = (
        normalizar_fecha(fecha_desde, "fecha_desde")
        if fecha_desde is not None else None
    )

    hasta = (
        normalizar_fecha(fecha_hasta, "fecha_hasta")
        if fecha_hasta is not None else None
    )

    if desde is not None and hasta is not None and desde > hasta:
        raise HTTPException(
            status_code=400,
            detail="fecha_desde no puede ser posterior a fecha_hasta"
        )

    fecha_desde = desde.isoformat() if desde is not None else None
    fecha_hasta = hasta.isoformat() if hasta is not None else None

    filtros = []
    params = {"limite": limite, "desplazamiento": desplazamiento}

    if cliente_id is not None:
        filtros.append("p.cliente_id = $cliente_id")
        params["cliente_id"] = cliente_id

    if estado is not None:
        filtros.append("p.estado_actual = $estado")
        params["estado"] = estado

    if fecha_desde is not None:
        filtros.append(
            "STR_TO_MILLIS(p.fecha_creacion) >= STR_TO_MILLIS($desde)"
        )
        params["desde"] = fecha_desde

    if fecha_hasta is not None:
        filtros.append(
            "STR_TO_MILLIS(p.fecha_creacion) <= STR_TO_MILLIS($hasta)"
        )
        params["hasta"] = fecha_hasta

    where = (" WHERE " + " AND ".join(filtros)) if filtros else ""

    sql = (
        "SELECT p.pedido_id, p.cliente_id, p.fecha_creacion, "
        "p.estado_actual, p.total, p.moneda FROM pedidos p"
        + where
        + " ORDER BY STR_TO_MILLIS(p.fecha_creacion) DESC, p.pedido_id DESC"
        + " LIMIT $limite OFFSET $desplazamiento"
    )

    return buscar(sql, params)


@app.get(
    "/pedidos/{pedido_id}",
    responses=respuestas_error({
        404: "Pedido no encontrado.",
        503: "No fue posible leer Couchbase.",
    }),
)
def consultar_pedido(pedido_id: str):
    return obtener("pedidos", f"pedido::{pedido_id}")[0]


@app.post(
    "/pedidos", status_code=201,
    responses=respuestas_error({
        400: "Cliente o producto inactivo, stock insuficiente o monedas incompatibles.",
        404: "Cliente o producto requerido no encontrado.",
        409: "El identificador del pedido ya existe.",
        503: "Transacción no disponible, expirada o de confirmación incierta; verifica el pedido antes de reintentar.",
    }),
)
def crear_pedido(datos: PedidoEntrada):
    # Consolidar cantidades antes de iniciar la transacción (ERR-002).
    cantidades: dict[str, int] = {}
    for item in datos.items:
        cantidades[item.producto_id] = (
            cantidades.get(item.producto_id, 0) + item.cantidad
        )

    # El identificador y la fecha no cambian si el SDK reintenta la transacción.
    pedido_id = f"ORD-{uuid4().hex[:12].upper()}"
    clave_pedido = f"pedido::{pedido_id}"
    fecha = ahora()
    doc_confirmado = None
    rechazo = None

    def leer(ctx, coleccion, clave):
        try:
            return ctx.get(coleccion, clave)
        except DocumentNotFoundException:
            raise HTTPException(404, f"Documento no encontrado: {clave}")

    def transaccion(ctx):
        nonlocal doc_confirmado, rechazo
        # Reiniciar el estado local en cada intento automático del SDK.
        doc_confirmado = None
        rechazo = None
        try:
            cliente = leer(
                ctx, clientes, f"cliente::{datos.cliente_id}"
            ).content_as[dict]
            if not cliente.get("activo", True):
                raise HTTPException(400, "El cliente está inactivo")

            items = []
            total = Decimal("0")
            moneda = None
            for producto_id, cantidad in cantidades.items():
                resultado = leer(ctx, productos, f"producto::{producto_id}")
                producto = resultado.content_as[dict]
                if not producto.get("activo", True):
                    raise HTTPException(400, f"Producto inactivo: {producto_id}")
                stock = int(producto.get("stock", 0))
                if cantidad > stock:
                    raise HTTPException(400, f"Stock insuficiente: {producto_id}")

                actual = producto.get("moneda", "PEN")
                if moneda and actual != moneda:
                    raise HTTPException(400, "No se pueden mezclar monedas")
                moneda = actual
                precio = Decimal(str(producto["precio"]))
                subtotal = precio * cantidad
                total += subtotal
                items.append({
                    "producto_id": producto_id,
                    "nombre": producto["nombre"],
                    "cantidad": cantidad,
                    "precio_unitario": float(precio),
                    "subtotal": float(subtotal),
                })

                # El descuento queda preparado, no confirmado, hasta el commit.
                producto["stock"] = stock - cantidad
                producto["version"] = producto.get("version", 0) + 1
                ctx.replace(resultado, producto)

            doc = {
                "tipo": "pedido", "pedido_id": pedido_id,
                "cliente_id": datos.cliente_id,
                "cliente_resumen": {
                    "nombre": cliente.get("nombre"),
                    "email": cliente.get("email"),
                },
                "fecha_creacion": fecha,
                "estado_actual": "pendiente",
                "items": items,
                "total": float(total),
                "moneda": moneda or "PEN",
                "pago": {"metodo": None, "transaccion_id": None,
                         "estado": "pendiente", "fecha": None},
                "envio": {"direccion": datos.direccion_envio or cliente.get("direccion", ""),
                          "courier": None, "tracking": None, "estado": "pendiente"},
                "historial_estados": [{"estado": "pendiente", "fecha": fecha}],
            }
            ctx.insert(pedidos, clave_pedido, doc)
            doc_confirmado = doc
        except HTTPException as exc:
            # Conservar el motivo de negocio aunque el SDK envuelva la excepción.
            rechazo = exc
            raise

    try:
        cluster = obtener_cluster()
        clientes = obtener_coleccion("clientes")
        productos = obtener_coleccion("productos")
        pedidos = obtener_coleccion("pedidos")
        cluster.transactions.run(transaccion)
    except TransactionCommitAmbiguous as exc:
        raise HTTPException(
            503,
            f"Confirmación incierta del pedido {pedido_id}. "
            "Verifica su existencia antes de intentar crear otro pedido."
        ) from exc
    except TransactionExpired as exc:
        raise HTTPException(503, "La transacción agotó el tiempo de espera") from exc
    except TransactionFailed as exc:
        if rechazo is not None:
            raise rechazo from exc
        if isinstance(exc.inner_cause, DocumentNotFoundException):
            raise HTTPException(404, "Documento requerido no encontrado") from exc
        if isinstance(exc.inner_cause, DocumentExistsException):
            raise HTTPException(409, f"Ya existe: {clave_pedido}") from exc
        raise HTTPException(503, "No fue posible completar la transacción del pedido") from exc
    except CouchbaseException as exc:
        raise HTTPException(503, "No fue posible realizar la operación en Couchbase") from exc

    return doc_confirmado


@app.patch(
    "/pedidos/{pedido_id}/pago",
    responses=respuestas_error({
        404: "Pedido no encontrado.",
        409: "El pedido no está pendiente o fue modificado concurrentemente.",
        503: "No fue posible leer o actualizar el pedido.",
    }),
)
def registrar_pago(pedido_id: str, datos: PagoEntrada):
    clave = f"pedido::{pedido_id}"
    doc, cas = obtener("pedidos", clave)
    if doc.get("estado_actual") != "pendiente":
        raise HTTPException(409, "Solo se puede pagar un pedido pendiente")
    fecha = ahora()
    doc["pago"] = {"metodo": datos.metodo, "transaccion_id": datos.transaccion_id,
                   "estado": "pagado", "fecha": fecha}
    doc["estado_actual"] = "pagado"
    doc.setdefault("historial_estados", []).append({"estado": "pagado", "fecha": fecha})
    return reemplazar("pedidos", clave, doc, cas)


@app.patch(
    "/pedidos/{pedido_id}/envio",
    responses=respuestas_error({
        404: "Pedido no encontrado.",
        409: "El pedido está entregado o fue modificado concurrentemente.",
        503: "No fue posible leer o actualizar el pedido.",
    }),
)
def registrar_envio(pedido_id: str, datos: EnvioEntrada):
    clave = f"pedido::{pedido_id}"
    doc, cas = obtener("pedidos", clave)
    if doc.get("estado_actual") == "entregado":
        raise HTTPException(409, "No se puede cambiar el envío de un pedido entregado")
    doc["envio"] = {
        **doc.get("envio", {}),
        **datos.model_dump(),
    }
    return reemplazar("pedidos", clave, doc, cas)


@app.patch(
    "/pedidos/{pedido_id}/estado",
    responses=respuestas_error({
        400: "Estado no permitido o faltan courier y tracking para enviar.",
        404: "Pedido no encontrado.",
        409: "Transición no permitida o modificación concurrente.",
        503: "No fue posible leer o actualizar el pedido.",
    }),
)
def cambiar_estado(pedido_id: str, datos: EstadoEntrada):
    clave = f"pedido::{pedido_id}"
    doc, cas = obtener("pedidos", clave)
    actual = doc.get("estado_actual")
    if datos.estado not in ESTADOS or actual not in ESTADOS:
        raise HTTPException(400, "Estado no permitido")
    if actual == "pendiente":
        raise HTTPException(409, "Registra el pago mediante /pago antes de avanzar")
    if ESTADOS.index(datos.estado) != ESTADOS.index(actual) + 1:
        raise HTTPException(409, f"Transición no permitida: {actual} -> {datos.estado}")
    if datos.estado == "enviado":
        envio = doc.get("envio") or {}
        if not envio.get("courier") or not envio.get("tracking"):
            raise HTTPException(400, "Registra courier y tracking antes de enviar")
        envio["estado"] = "enviado"
        doc["envio"] = envio
    if datos.estado == "entregado":
        doc.setdefault("envio", {})["estado"] = "entregado"
    fecha = ahora()
    doc["estado_actual"] = datos.estado
    doc.setdefault("historial_estados", []).append(
        {"estado": datos.estado, "fecha": fecha}
    )
    return reemplazar("pedidos", clave, doc, cas)


@app.get(
    "/dashboard/resumen",
    responses=respuestas_error({
        503: "Consulta SQL++ no disponible.",
    }),
)
def resumen():
    sql = ("SELECT p.estado_actual AS estado, COUNT(1) AS cantidad "
           "FROM pedidos p GROUP BY p.estado_actual")
    filas = buscar(sql, {})
    return {"pedidos_por_estado": {
        f["estado"]: f["cantidad"] for f in filas if f.get("estado")
    }}
