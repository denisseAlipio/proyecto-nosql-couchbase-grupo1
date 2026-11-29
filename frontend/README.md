# Frontend — CommerceFlow (Grupo 1)

Interfaz web HTML, CSS y JavaScript, sin npm ni instalación de dependencias frontend. Consume la API REST de FastAPI y Couchbase.

## Cómo probar en Windows

**Requisitos:** Docker/Couchbase ya iniciados; FastAPI disponible en http://127.0.0.1:8000.

Terminal 1 (backend):
```powershell
cd "$HOME\Documents\proyecto-nosql-couchbase-grupo1\backend"
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

Terminal 2 (frontend):
```powershell
cd "$HOME\Documents\proyecto-nosql-couchbase-grupo1\frontend"
py -3.12 -m http.server 5500 --bind 127.0.0.1
```

Abrir **http://127.0.0.1:5500**. No abrir el HTML haciendo doble clic, porque eso utiliza una URL `file://` sin el origen autorizado por CORS.

## Pantallas

- **Panel general:** conteo real de pedidos por estado desde `GET /dashboard/resumen`, distribución y últimos pedidos.
- **Pedidos:** filtro por cliente, estado y fecha; vista de detalle con ítems y líneas de historial; crear pedido; registrar pago simulado, envío y transiciones de estados.
- **Clientes:** listar, crear, editar y borrar documentos de prueba. La interfaz protege `CLI-001` de eliminación accidental.
- **Productos:** listar, crear, editar y borrar documentos de prueba. La interfaz protege `PROD-001` y `PROD-002` de eliminación accidental.

Los valores numéricos del panel vienen de la API; no están simulados. En listados hay límites de página: 20 pedidos, 100 clientes y 100 productos. Esos límites **no significan que Couchbase tenga solo esa cantidad**.

## Seguridad y alcance

- Destinado solo a demo local. No incluye inicio de sesión ni control de permisos.
- Pagos y couriers simulados; la aplicación no realiza pagos financieros.
- El backend comprueba disponibilidad de stock al crear pedidos, pero aún no descuenta ni reserva stock.
- Para crear pedidos, los productos y clientes deben existir.
- No subir el archivo `backend/.env` ni credenciales de Couchbase a GitHub.
- Si falla la conexión, revisar que la API esté en 8000, el servidor de la página en 5500 y Couchbase en ejecución.
- El código se subió como primera implementación funcional, **requiere pruebas de integración locales** antes de presentarlo como terminado.

## Evidencia sugerida

1. Panel con datos reales.
2. Clientes y productos listados.
3. Creación de un pedido de varios artículos.
4. Pago simulado y cambio de estado.
5. Detalle final con cinco estados.

La demostración principal debe ejecutarse desde la interfaz web y puede corroborarse en Swagger/Couchbase.
