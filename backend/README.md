# Backend API — Couchbase + FastAPI

## Estado

Implementación inicial del backend del proyecto de comercio electrónico (rama `backend-api`). El código **no ha sido probado contra cada endpoint en la computadora de todos los integrantes**. El endpoint GET /pedidos/ORD-001 sí fue probado previamente por la estudiante, con respuesta 200, antes de ampliar los módulos.

## 1. Configurar sin exponer credenciales

En Windows PowerShell, desde la raíz del repositorio:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env
```

Completa `CB_USERNAME` y `CB_PASSWORD` en **tu máquina**. Nunca compartas ni subas `.env`. Docker y Couchbase deben estar iniciados y el bucket `ecommerce_db`, scope `gestion_pedidos` y collections `clientes`, `productos`, `pedidos` deben existir.

> Si la base contiene datos de las pruebas de 100 000 pedidos o de failover, **no ejecutar otra carga masiva**. Esta API prueba contra esa instancia sin recrear su contenido.

## 2. Arrancar

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Abrir `http://127.0.0.1:8000/docs`. Si no inicia, revisar consola. Para detener: Ctrl+C.

## 3. Endpoints

| Método | Ruta | Operación |
| --- | --- | --- |
| GET | `/`, `/salud` | Comprobar servidor FastAPI |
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

El parámetro `limite` está acotado a 1–100. Filtros SQL++: `cliente_id`, `estado`, `fecha_desde`, `fecha_hasta`. Fechas en ISO 8601, por ejemplo `2026-11-22T00:00:00-05:00`.

## 4. Prueba no destructiva

1. `GET /salud` debe responder `estado=OK`.
2. `GET /pedidos/ORD-001` debe retornar el documento original por KV.
3. `GET /clientes/CLI-001` debe recuperar al cliente.
4. `GET /productos/PROD-001` debe recuperar el primer producto.
5. `GET /pedidos?cliente_id=CLI-001&limite=5` debe devolver registros de ese cliente.
6. `GET /dashboard/resumen` debe contar pedidos agrupados por estado.

Para probar **escrituras** sin tocar documentos originales: crear un nuevo cliente con `POST /clientes`, un nuevo producto con `POST /productos`, luego un pedido con esos IDs. Usar los IDs devueltos por la API (son aleatorios). Nunca ejecutar DELETE sobre `CLI-001` o `PROD-001`.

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

- Se valida disponibilidad de stock al crear pedidos, pero **aún no se descuenta ni reserva stock**. No usar el prototipo para ventas reales.
- Los cambios de estado usan CAS para evitar que dos escrituras simultáneas sobrescriban el mismo documento; no reemplaza transacciones entre documentos.
- Los métodos de pago son **registros simulados**; no se integró una pasarela bancaria.
- DELETE de clientes o productos no borra pedidos históricos que contienen referencias y resúmenes.
- Los filtros por fecha comparan las representaciones ISO 8601 almacenadas como texto; para un sistema de producción convendría normalizar a UTC o usar fechas comparables de manera robusta.
- La API no implementa autenticación/autorización de usuarios. No exponer el servidor a Internet.
- Las pruebas SQL++ dependen de Query/índices. Verificar consultas y planes `EXPLAIN` en el entorno real.

**Reparto:** el responsable de frontend puede consumir la API con `fetch` en `http://127.0.0.1:8000` (CORS habilitado para localhost:5500 y localhost:3000). Antes de integrar, confirmar el origen exacto y acordar los campos del JSON.
