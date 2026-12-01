# CommerceFlow — Evaluación experimental de GSI y consistencia

## 1. Alcance y entorno

Pruebas realizadas el 30 de noviembre de 2026 (UTC−5), antes de incorporar el segundo nodo. Se evaluaron seis consultas SQL++ sobre Couchbase Server Community 7.6.1, desde Python 3.12 y el SDK Couchbase 4.7.0. El equipo empleó un AMD Ryzen 7 5700X (8 núcleos, 16 hilos), Docker Engine 29.9.3 con 16 CPU lógicas y 15.56 GiB disponibles, un nodo Data/Query/Index, cuota Data 1024 MiB, Index 256 MiB y bucket 256 MiB, sin réplicas. Estas condiciones se registraron durante las pruebas; no forman parte de los contadores JSON.

Colecciones de `ecommerce_db.gestion_pedidos`: 100 clientes, 2 productos, 100 001 pedidos. Los conteos comerciales coinciden al inicio y fin de las dos fases. Se conservaron los datos durante la comparación; las fechas sintéticas futuras no se corrigieron antes de medir.

## 2. Archivos de evidencia

| Archivo | Contenido |
|---|---|
| `planes_sin_gsi.json` | Seis planes EXPLAIN, SQL y parámetros originales |
| `planes_con_gsi.json` | Seis planes EXPLAIN después de crear cuatro GSI |
| `rendimiento_sin_gsi.json` | Seis calentamientos y 60 muestras sin GSI |
| `rendimiento_con_gsi.json` | Seis calentamientos y 60 muestras con GSI |
| `consistencia_con_gsi.json` | 30 escrituras y 60 lecturas comparadas |

Los tres scripts están en [`../../scripts/`](../../scripts/) y las definiciones GSI en [`../commerceflow_indices_gsi.sql`](../commerceflow_indices_gsi.sql). Los cinco JSON se conservan sin modificaciones.

## 3. Metodología y consultas

Una ejecución de calentamiento y diez mediciones por consulta y fase; ejecución secuencial, sin carga concurrente intencional, con REQUEST_PLUS. El calentamiento no integra las estadísticas. Se registraron `servidor_execution_ms` (tiempo de ejecución del servidor), `servidor_elapsed_ms` (tiempo total del servidor) y `cliente_ms` (tiempo observado en Python al consumir las filas, antes de procesar las métricas). No son tiempos HTTP ni del navegador.

| Código | Consulta |
|---|---|
| Q01 | Listado general, 20 pedidos, desplazamiento 0 |
| Q02 | Cliente CLI-TEST-077 |
| Q03 | Estado pagado |
| Q04 | Noviembre de 2026 en UTC−5, límites inclusivos a precisión de milisegundos |
| Q05 | Cliente, estado y rango temporal combinados |
| Q06 | Agrupación por estado mediante COUNT(1) |

Q01–Q05 usan la misma proyección de seis campos, orden descendente por `STR_TO_MILLIS(fecha_creacion)` y `pedido_id`, límite 20 y desplazamiento 0. Q06 devuelve cinco grupos. El SQL exacto y los parámetros se encuentran en los JSON, sin necesidad de reescribirlos.

## 4. Resultados auditados

Medias calculadas sobre las diez muestras por consulta, en milisegundos. Reducción = (1 − tiempo con GSI / tiempo sin GSI) × 100.

| Consulta | Índice elegido con GSI | Filas | Sin GSI (ms) | Con GSI (ms) | Reducción |
|---|---|---:|---:|---:|---:|
| Q01 | idx_pedidos_fecha | 20 | 1109.477 | 2.034 | 99.82 % |
| Q02 | idx_pedidos_cliente_fecha | 20 | 1319.363 | 2.019 | 99.85 % |
| Q03 | idx_pedidos_estado_fecha | 20 | 1349.642 | 2.344 | 99.83 % |
| Q04 | idx_pedidos_fecha | 20 | 1258.804 | 3.287 | 99.74 % |
| Q05 | idx_pedidos_cliente_estado_fecha | 20 | 1281.029 | 3.459 | 99.73 % |
| Q06 | idx_pedidos_fecha | 5 | 1037.522 | 251.231 | 75.79 % |

Media global de ejecución del servidor: 1225.972933 → 44.062150 ms (96.41 %; factor 27.82). Tiempo total del servidor: 1226.013633 → 44.114367 ms (96.40 %). Latencia en Python: 1227.448713 → 45.190390 ms (96.32 %). Las cifras se recalcularon con muestras sin redondear; las medias por consulta se muestran a tres decimales.

Sin GSI, las seis consultas emplearon #sequentialscan y Fetch; cinco emplearon Order. Con GSI, las seis emplearon índices y ninguna mostró Fetch u Order. Q06 eligió idx_pedidos_fecha, no el índice por estado previsto inicialmente.

Las huellas SHA-256 registradas coinciden entre fases y entre calentamientos y muestras de cada consulta. El script canoniza las filas y las ordena antes de calcular la huella: verifica equivalencia de contenido con multiplicidad, no el orden de retorno. Los archivos no incluyen todas las filas de rendimiento, por lo que no permiten recalcular esas huellas desde cero. Las métricas de advertencias registradas son cero.

## 5. Consistencia

Se efectuaron diez ciclos CREATE, UPDATE y DELETE con documentos de tipo `prueba_consistencia` y claves únicas, caducidad de una hora y limpieza prevista. El script fuerza el índice `idx_pedidos_cliente_fecha` mediante USE INDEX, consulta primero NOT_BOUNDED e inmediatamente después REQUEST_PLUS y compara las filas con los valores esperados. No realiza pedidos comerciales ni modifica existencias.

| Operación | NOT_BOUNDED | REQUEST_PLUS |
|---|---:|---:|
| CREATE | 0/10 | 10/10 |
| UPDATE | 0/10 | 10/10 |
| DELETE | 0/10 | 10/10 |
| Total | 0/30 | 30/30 |

Se verificaron las 60 comparaciones individuales; no quedaron claves temporales y el conteo de pedidos comerciales fue 100 001 antes y después. La tasa observada de discrepancias en NOT_BOUNDED no implica una tasa universal; REQUEST_PLUS se ejecutó en segundo lugar, por lo que también transcurrió más tiempo desde la escritura.

## 6. Reproducción en un entorno aislado

No eliminar índices, recrear contenedores ni cambiar la topología del clúster operativo para repetir esta evaluación. Utilizar una instalación de prueba separada con la misma versión, configuración y conjunto de datos. La comparación histórica se hizo con un solo nodo y sin réplicas, no con el clúster multinodo posterior. La cantidad de documentos no garantiza identidad del conjunto; una carga regenerada puede producir otras huellas y tiempos. Para una repetición exacta se requiere una copia de los datos originales; no se incluye un backup completo en Git.

Preparar Python y las dependencias de `backend/requirements.txt`, configurar `backend/.env` localmente (sin publicarlo) y ejecutar desde la raíz del repositorio. Los scripts originales leen/escriben en la carpeta hermana `../Respaldos-CommerceFlow`, no en esta carpeta de evidencias; rechazan sobrescribir archivos de salida existentes. Usar un directorio de trabajo de prueba sin archivos históricos con los mismos nombres, o archivar esos archivos antes de repetir. No reemplazar los JSON históricos.

En PowerShell, con el entorno virtual del backend configurado:

```powershell
# Fase 1: instancia de prueba sin GSI.
.\backend\.venv\Scripts\python.exe scripts/commerceflow_planes_gsi.py --fase sin_gsi
.\backend\.venv\Scripts\python.exe scripts/commerceflow_rendimiento_gsi_v2.py --fase sin_gsi
```

Crear los cuatro índices en Query Workbench usando `documentacion/commerceflow_indices_gsi.sql`, exclusivamente en la instancia de prueba. Verificar que estén online. No cambiar los datos, recursos ni configuración durante la comparación.

```powershell
# Fase 2: misma instancia de prueba con cuatro GSI.
.\backend\.venv\Scripts\python.exe scripts/commerceflow_planes_gsi.py --fase con_gsi
.\backend\.venv\Scripts\python.exe scripts/commerceflow_rendimiento_gsi_v2.py --fase con_gsi

# Consistencia: después de completar la comparación de rendimiento.
.\backend\.venv\Scripts\python.exe scripts/commerceflow_consistencia_gsi.py
```

El benchmark usa las consultas de `planes_sin_gsi.json` generado en la misma campaña y compara sus resultados con la referencia de esa campaña. No mezclar nuevas ejecuciones con referencias históricas de otro conjunto de datos.

## 7. Límites de la evidencia

- Comparación secuencial de seis consultas y diez muestras por fase; no evalúa throughput, concurrencia, latencia HTTP ni costo de mantenimiento de índices bajo escritura.
- No se aleatorizó el orden de las fases ni se midió por separado el efecto de las cachés.
- Las pruebas posteriores de replicación y recuperación no son parte de esta comparación.
- Auditoría de los archivos: estructura, SQL/parámetros, planes, muestras, estadísticas, huellas registradas y comparaciones de consistencia. No constituye una nueva ejecución ni una prueba de restauración.
- No se detectaron credenciales, correos ni tokens de autenticación en los cinco JSON; contienen identificadores de prueba, definiciones SQL++ y metadatos técnicos del entorno.
