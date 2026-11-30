# Scripts originales de pruebas Couchbase (Grupo 1)

Estos cinco archivos Python fueron recuperados de la laptop de desarrollo y aportados al proyecto. **No se ejecutaron nuevamente durante esta incorporación a GitHub.** Los tiempos y conteos del informe corresponden a las pruebas previas.

## Orden y función
1. `prueba_conexion.py`: verifica acceso a `cliente::CLI-001`.
2. `prueba_crud_kv.py`: ejecuta inserción, lectura, actualización y eliminación del cliente de prueba `CLI-KV-001`. **No repetir si existe esa clave**: `insert()` fallaría.
3. `generar_clientes.py`: crea o actualiza 99 clientes `CLI-TEST-002` a `CLI-TEST-100`. Con el cliente original `CLI-001` suman 100.
4. `generar_pedidos.py`: parte de `pedido::ORD-001` y crea o actualiza 99 999 pedidos con IDs `pedido::ORD-TEST-000002` hasta `pedido::ORD-TEST-100000`. Modifica cantidades, totales y fechas sintéticas.
5. `diversificar_pedidos.py`: recupera los 100 clientes y modifica los 99 999 pedidos de prueba para distribuir cliente, estado, historial, pago y envío. Conserva `pedido::ORD-001`.

## Requisitos
- Python y `pip install -r scripts/requirements.txt`.
- Couchbase accesible en `couchbase://127.0.0.1`, usuario `Administrator`, bucket `ecommerce_db`, scope `gestion_pedidos`, colecciones `clientes` y `pedidos`.
- Documento inicial `cliente::CLI-001` y plantilla `pedido::ORD-001` creados previamente.
- Los scripts solicitan la contraseña con `getpass()`; no contienen una contraseña escrita.

## Precaución
**No ejecutar los scripts masivos sobre un entorno con datos importantes sin respaldo.** Usan `upsert()` o `replace()` y pueden sobrescribir documentos existentes. El generador de pedidos debe ejecutarse antes que el diversificador, y los clientes deben existir antes de diversificar.

Para inspeccionar el código sin ejecutarlo, abrir los archivos en un editor de texto. Para ejecutar deliberadamente desde PowerShell, situarse en la raíz del repositorio y usar `python scripts/nombre_archivo.py`.

## Comprobación
Consultar `sql/verificar_carga_100k.sqlpp` desde Query Workbench. Los resultados de referencia del informe fueron 100 000 pedidos, 100 clientes distintos y 99 999 pedidos sintéticos diversificados; la ejecución actual podría variar si se modifica el entorno.

**No subir archivos de contraseñas, volúmenes Docker ni exportaciones de datos sensibles.**
