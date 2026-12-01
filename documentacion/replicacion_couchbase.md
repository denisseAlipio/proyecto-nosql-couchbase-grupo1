# Replicación de Couchbase — CommerceFlow (Grupo 1)

## 1. Arquitectura verificada

Couchbase Community 7.6.1, dos contenedores en el mismo equipo Windows con Docker Desktop. Nodo 1: Data, Query e Index. Nodo 2: Data. Bucket `ecommerce_db`, CouchStore, 256 MiB por nodo, una réplica, TTL 0, durabilidad mínima `none`. Cuotas de servicios: Data 1024 MiB e Index 256 MiB. Scope `gestion_pedidos`; colecciones `clientes`, `productos`, `pedidos`.

| Nodo | Contenedor | Administración externa | KV externo | Volumen |
|---|---|---|---|---|
| 1 | couchbase-grupo1 | 127.0.0.1:8091 | 127.0.0.1:11210 | couchbase_grupo1_data (prefijo de proyecto Compose) |
| 2 | couchbase-grupo1-nodo2 | 127.0.0.1:9091 | 127.0.0.1:21210 | couchbase_grupo1_nodo2_data (nombre explícito) |

Query del nodo 1: 127.0.0.1:8093. Red compartida: default del proyecto Compose. En el entorno probado, las IP internas fueron 172.18.0.2 y 172.18.0.3; no asumir que serán iguales en otro equipo. Docker puede cambiar las IP internas al recrear contenedores; comprobar la configuración del clúster antes de operar.

## 2. Instalación existente (equipo de integración)

Si tu equipo todavía tiene un solo nodo, sigue primero la [guía de actualización](GUIA_ACTUALIZACION.md#2-actualizar-una-instalación-existente). No uses las instrucciones de instalación nueva para migrar un clúster existente.

El nodo 1 fue creado por Compose y el nodo 2 por `docker run`. El archivo actualizado describe ambos contenedores, pero **no adopta automáticamente el segundo contenedor en Compose**. No ejecutar `docker compose up`, `down`, `down -v`, ni eliminar/recrear contenedores o volúmenes para aplicar este archivo. No cambiar el nombre del proyecto Compose. Los nombres observados de los volúmenes son `proyecto-nosql-couchbase-grupo1_couchbase_grupo1_data` y `couchbase_grupo1_nodo2_data`.

Para comprobar la definición sin aplicar cambios, desde la raíz del repositorio:

```powershell
docker compose config --quiet
docker compose config --services
docker ps --filter name=couchbase-grupo1
```

Si ambos contenedores ya existen, administrar su inicio/parada mediante Docker Desktop o `docker start` / `docker stop` con sus nombres reales. Antes de detener, cerrar FastAPI y evitar operaciones activas. Antes de iniciar FastAPI, verificar que los dos nodos estén saludables y la replicación sincronizada. No ejecutar otra carga de datos ni volver a crear los índices existentes.

## 3. Instalación nueva (solo en entorno limpio)

Procedimiento propuesto, no validado de principio a fin desde cero. La [guía general](GUIA_ACTUALIZACION.md#3-instalación-desde-cero) detalla la carga inicial y las comprobaciones.

1. Comprobar que no existan contenedores, volúmenes ni puertos de una instalación anterior. Desde la raíz ejecutar `docker compose config --quiet` y `docker compose up -d`. Esta instrucción **no aplica al equipo de integración**. Los puertos originales del nodo 1 se conservan publicados en todas las interfaces; usar solo en un entorno de desarrollo protegido por firewall, sin exponerlo a Internet. Nodo 2 limitado a localhost.
2. Inicializar únicamente el nodo 1 en http://127.0.0.1:8091, crear el clúster Couchbase-Grupo1, habilitar Data, Query e Index, configurar las cuotas indicadas y una contraseña local. Crear el bucket y las colecciones de la sección 1; inicialmente puede mantenerse 0 réplicas. No inicializar el nodo 2 como clúster independiente.
3. Configurar la dirección externa del nodo 1 desde PowerShell (curl solicitará la contraseña sin incluirla en el comando):

   ```powershell
   curl.exe --fail -u Administrator -X PUT "http://127.0.0.1:8091/node/controller/setupAlternateAddresses/external" --data "hostname=127.0.0.1&mgmt=8091&kv=11210&n1ql=8093"
   ```

4. Obtener la IP interna real del nodo 2 con `docker inspect couchbase-grupo1-nodo2 --format '{{json .NetworkSettings.Networks}}'`. En Servers del nodo 1, Add Server: introducir esa IP, seleccionar solo Data y completar la incorporación. No ejecutar Rebalance aún.
5. Configurar la dirección externa del nodo 2 una vez incorporado:

   ```powershell
   curl.exe --fail -u Administrator -X PUT "http://127.0.0.1:9091/node/controller/setupAlternateAddresses/external" --data "hostname=127.0.0.1&mgmt=9091&kv=21210"
   ```

6. En Buckets, editar `ecommerce_db` y habilitar una réplica; conservar el resto de opciones. En Servers, ejecutar Rebalance. Verificar ambos nodos activos y saludables, sin advertencias de réplicas pendientes. Comprobar los puertos externos anunciados. Si no coinciden, corregir antes de conectar la API.
7. Crear/cargar los datos siguiendo las instrucciones de carga del proyecto (solo una vez y en una base vacía), o restaurar un respaldo compatible de forma controlada. Ejecutar `documentacion/commerceflow_indices_gsi.sql` una vez si los cuatro índices no existen; si se restauraron junto a los datos, no recrearlos. Confirmar que estén online. El respaldo del equipo de integración excluyó metadatos Query a nivel de bucket; se verificó con `cbbackupmgr info`, pero no se ha probado una restauración real.
8. Copiar `backend/.env.example` a `backend/.env` solo si este último no existe; completar credenciales locales. Preparar el entorno Python del backend según su README. Iniciar FastAPI y frontend. Comprobar `/salud`, listados, detalle de pedido y dashboard. Si una conexión anterior al Rebalance falla, reiniciar FastAPI. Si persiste, comprobar direcciones alternativas y probar `network=external` en la cadena de conexión local. No compartir `.env` ni guardar contraseñas en Git.

## 4. Resultados de la validación del equipo de integración

- Una réplica configurada y 1024 vBuckets: 512 activos y 512 réplica por nodo. Antes de las pruebas de escritura, 100112 documentos activos y 100112 réplicas en todo el bucket (incluye nueve documentos de `_default`).
- Una transacción de pedido con dos productos actualizó inventarios y creó el pedido; los cuatro documentos temporales (cliente, productos y pedido) tenían una copia activa y otra réplica con contenido idéntico. Los productos activos estaban en el nodo 1; cliente y pedido activos, en el nodo 2.
- Al detener temporalmente el nodo 2, una lectura KV activa del pedido temporal agotó el tiempo de espera; `get_any_replica()` recuperó su contenido idéntico desde el nodo 1. Al reiniciar el nodo 2, ambos nodos recuperaron estado healthy/active y los endpoints salud, pedido y dashboard devolvieron HTTP 200 sin reiniciar FastAPI.
- Tras eliminar los cuatro documentos temporales: 100 clientes, 2 productos y 100001 pedidos en `gestion_pedidos`. Los documentos internos no se eliminaron.

## 5. Alcance y límites

Esto demuestra replicación interna y recuperación de un documento mediante lectura explícita de réplica. No se realizó failover ni promoción de réplicas a activas, no se garantiza disponibilidad completa del backend durante una caída y no se demostró recuperación frente a un fallo del equipo físico. Query e Index están solo en el nodo 1; los índices GSI no tienen réplicas automáticas en esta edición. No confundir `REQUEST_PLUS` (consistencia de consultas) con durabilidad de escrituras o replicación síncrona. La configuración Compose revisada no se ha desplegado de nuevo: los resultados corresponden al clúster configurado manualmente.

## Referencias oficiales

- https://docs.docker.com/reference/compose-file/volumes/
- https://docs.docker.com/reference/cli/docker/compose/config/
- https://docs.couchbase.com/server/7.6/manage/manage-nodes/add-node-and-rebalance.html
- https://docs.couchbase.com/server/7.6/rest-api/rest-set-up-alternate-address.html
- https://docs.couchbase.com/python-sdk/current/howtos/managing-connections.html
