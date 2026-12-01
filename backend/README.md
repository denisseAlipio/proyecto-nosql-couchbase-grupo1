# Backend API — Couchbase + FastAPI

## Estado

Backend integrado y mejorado en la fase 2. En el equipo de integración se validaron CRUD, transacciones, concurrencia, filtros, paginación, consistencia, replicación y 12/12 comprobaciones finales HTTP. Cada integrante debe verificar su instalación con la [guía de actualización](../documentacion/GUIA_ACTUALIZACION.md).

## 1. Configurar sin exponer credenciales

En Windows PowerShell, desde la raíz del repositorio:

```powershell
cd backend
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Completa `CB_USERNAME` y `CB_PASSWORD` en **tu máquina**. Nunca compartas ni subas `.env`. Docker y Couchbase deben estar iniciados y el bucket `ecommerce_db`, scope `gestion_pedidos` y collections `clientes`, `productos`, `pedidos` deben existir.

> Si la base contiene datos de las pruebas de 100 000 pedidos o de replicación, **no ejecutar otra carga masiva**. Esta API prueba contra esa instancia sin recrear su contenido.

## 2. Arrancar

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Abrir `http://127.0.0.1:8000/docs`. Si no inicia, revisar consola. Para detener: Ctrl+C.

## 3. Endpoints

| Método | Ruta | Operación |
| --- | --- | --- |
| GET | `/`, `/salud` | Raíz de la API y comprobación de Couchbase (KV y Query) |
| GET, POST | `/clientes` | Listar (máx. 100) y crear |
| GET, PUT, DELETE | `/clientes/{cliente_id}` | Consultar, reemplazar campos, eliminar |
| GET, POST | `/productos` | Listar (máx. 100) y crear |
| GET, PUT, DELETE | `/productos/{producto_id}` | Consultar, actualizar, eliminar |
| GET, POST | `/pedidos` | Listar con filtros o crear pedido multi-ítem |
| GET | `/pedidos/{pedido_id}` | Consultar pedido por KV |
| PATCH | `/pedidos/{pedido_id}/pago` | Registrar pago y pasar a pagado |
| PATCH | `/pedidos/{pedido_id}/envio` | Registrar courier y tracking |
| PATCH | `/pedidos/{pedido_id}/estado` | Avanzar a preparado, enviado, entregado |
| GET | `/dashboard/resumen` | Conteo de pedidos agrupados por estado |

Los listados de clientes, productos y pedidos admiten `limite` (1–100, por defecto 20) y `desplazamiento` (offset, mínimo 0). Filtros SQL++: `cliente_id`, `estado`, `fecha_desde`, `fecha_hasta`. Fechas en ISO 8601 con zona horaria obligatoria; comparación cronológica mediante STR_TO_MILLIS, por ejemplo `2026-11-22T00:00:00-05:00`.

## 4. Prueba no destructiva

1. `GET /salud` debe responder HTTP 200 si Couchbase está disponible.
2. `GET /pedidos/ORD-001` debe retornar el documento original por KV.
3. `GET /clientes/CLI-001` debe recuperar al cliente.
4. `GET /productos/PROD-001` debe recuperar el primer producto.
5. `GET /pedidos?cliente_id=CLI-001&limite=5` debe devolver registros de ese cliente.
6. `GET /dashboard/resumen` debe contar pedidos agrupados por estado.

Solo en un entorno de pruebas, si se acepta conservar los documentos nuevos (la API no tiene DELETE de pedidos), para probar **escrituras** sin tocar documentos originales: crear un nuevo cliente con `POST /clientes`, un nuevo producto con `POST /productos`, luego un pedido con esos IDs. Usar los IDs devueltos por la API (son aleatorios). Nunca ejecutar DELETE sobre `CLI-001`, `PROD-001` o `PROD-002`.

Ejemplo de cliente:
```json
{"nombre":"Cliente Demo API","email":"demo-api@example.com","telefono":"999000111","direccion":"Trujillo, Peru","activo":true}
```
Ejemplo de producto:
```json
{"nombre":"Producto Demo","categoria":"Pruebas","precio":12.5,"stock":20,"moneda":"PEN","activo":true}
```
Ejemplo de pedido, sustituyendo IDs:
```json
{"cliente_id":"CLI-ID_DEVUELTO","items":[{"producto_id":"PROD-ID_DEVUELTO","cantidad":2}],"direccion_envio":"Trujillo, Peru"}
```

Una vez creado el pedido, probar `PATCH /pago` con `{"metodo":"transferencia","transaccion_id":"TRX-DEMO-001"}`, `PATCH /estado` a preparado, `PATCH /envio` con courier y tracking, y luego `PATCH /estado` a enviado y entregado, en ese orden.

## 5. Límites conocidos del prototipo

- Crear un pedido valida cantidades acumuladas y descuenta stock junto con el registro del pedido mediante una transacción ACID. No existe cancelación ni reposición por cancelación. No usar para ventas reales.
- Los cambios de estado usan CAS. La actualización y eliminación de productos requieren la versión vigente (`version` en el cuerpo de PUT y parámetro de DELETE); un conflicto devuelve 409. Los documentos antiguos sin versión se tratan inicialmente como versión 0. No modificar inventario por fuera de la API durante operaciones concurrentes.
- Los métodos de pago son **registros simulados**; no se integró una pasarela bancaria.
- DELETE de clientes o productos no borra pedidos históricos que contienen referencias y resúmenes.
- Las consultas SQL++ usan REQUEST_PLUS. Esto no implica durabilidad síncrona ni disponibilidad total ante fallos. La paginación por offset puede desplazarse si hay escrituras concurrentes.
- La API no implementa autenticación/autorización de usuarios. No exponer el servidor a Internet.
- Las consultas dependen de Query; crear los cuatro GSI según la guía y verificar sus planes. Swagger documenta errores 400, 404, 409 y 503 según la ruta, además de la validación 422.

**Reparto:** el responsable de frontend puede consumir la API con `fetch` en `http://127.0.0.1:8000` (CORS habilitado para localhost:5500 y localhost:3000). Antes de integrar, confirmar el origen exacto y acordar los campos del JSON.
