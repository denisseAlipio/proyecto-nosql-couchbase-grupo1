# Frontend — CommerceFlow (Grupo 1)

Interfaz web HTML, CSS y JavaScript, sin npm ni instalación de dependencias frontend. Consume la API REST de FastAPI y Couchbase.

## Cómo probar en Windows

**Requisitos:** Docker/Couchbase ya iniciados; FastAPI disponible en http://127.0.0.1:8000.

Abrir ambas terminales en la raíz del repositorio. Preparar primero el [backend](../backend/README.md) y, si ya existe la instalación, seguir la [guía de actualización](../documentacion/GUIA_ACTUALIZACION.md).

Terminal 1 (backend):
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Terminal 2 (frontend):
```powershell
cd frontend
py -3.12 -m http.server 5500 --bind 127.0.0.1
```

Abrir **http://127.0.0.1:5500**. No abrir el HTML haciendo doble clic, porque eso utiliza una URL `file://` sin el origen autorizado por CORS.

## Pantallas

- **Panel general:** conteo real de pedidos por estado desde `GET /dashboard/resumen`, distribución y últimos pedidos.
- **Pedidos:** filtro por cliente, estado y fecha; vista de detalle con ítems y líneas de historial; crear pedido; registrar pago simulado, envío y transiciones de estados.
- **Clientes:** listar, crear, editar y borrar documentos de prueba. La interfaz protege `CLI-001` de eliminación accidental.
- **Productos:** listar, crear, editar y borrar documentos de prueba. La interfaz protege `PROD-001` y `PROD-002` de eliminación accidental.

Los valores numéricos del panel vienen de la API; no están simulados. Los listados de pedidos, clientes y productos permiten navegar por páginas de 20 registros. El catálogo de selección de productos y clientes se consulta aparte. El panel muestra datos reales, no el tamaño de la página.

## Seguridad y alcance

- Destinado solo a demo local. No incluye inicio de sesión ni control de permisos.
- Pagos y couriers simulados; la aplicación no realiza pagos financieros.
- El backend descuenta stock mediante una transacción al crear el pedido; los pagos no vuelven a descontarlo. Si la versión del producto cambió, la API puede devolver HTTP 409: actualizar los datos antes de reintentar una edición.
- Para crear pedidos, los productos y clientes deben existir.
- No subir el archivo `backend/.env` ni credenciales de Couchbase a GitHub.
- Si falla la conexión, revisar que la API esté en 8000, el servidor de la página en 5500 y Couchbase en ejecución.
- La integración funcional y la paginación fueron comprobadas en el equipo de integración. Cada integrante debe verificar su entorno. Las mejoras visuales y de experiencia de usuario corresponden a la fase 3.

## Evidencia sugerida

1. Panel con datos reales.
2. Clientes y productos listados.
3. Creación de un pedido de varios artículos.
4. Pago simulado y cambio de estado.
5. Detalle final con cinco estados.

La demostración principal debe ejecutarse desde la interfaz web y puede corroborarse en Swagger/Couchbase.
