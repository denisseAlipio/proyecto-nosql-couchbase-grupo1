# Scripts de carga y evaluación Couchbase (Grupo 1)

Los cinco scripts originales de carga y pruebas fueron recuperados de la laptop de desarrollo y aportados al proyecto. **No se ejecutaron nuevamente durante esta incorporación a GitHub.** Los tiempos y conteos del informe corresponden a las pruebas previas.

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

## Evaluación experimental (fase 2)

| Script | Función |
|---|---|
| `commerceflow_planes_gsi.py` | Capturar planes EXPLAIN de seis consultas. |
| `commerceflow_rendimiento_gsi_v2.py` | Medir tiempos de las seis consultas. |
| `commerceflow_consistencia_gsi.py` | Evaluar lecturas inmediatas con NOT_BOUNDED y REQUEST_PLUS. |

Consultar [metodología y resultados originales](../documentacion/resultados_experimentales/README.md) y revisar el código/argumentos de cada script antes de ejecutarlo. Utilizar un entorno separado y controlado para reproducir el escenario sin índices; no eliminar índices del clúster operativo. El ensayo de consistencia escribe y elimina documentos temporales; no tratarlo como una prueba de solo lectura. No ejecutar pruebas de escritura sobre datos ajenos.

En el equipo de integración se conservó un pedido adicional de prueba del ciclo completo (100 001 pedidos en total). Los generadores originales no lo reproducen por sí solos. Los resultados dependen del hardware, distribución de datos, índices, estado del clúster y versión de las dependencias.

Ver [OBS-001](../documentacion/OBS-001_fechas_sinteticas.md): 104 fechas de creación sintéticas fuera de 2026; el generador original y el conjunto medido se mantienen sin modificaciones. No volver a cargar los datos para corregir esta observación.
