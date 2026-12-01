# Guía de instalación y actualización — CommerceFlow

Windows, PowerShell, Docker Desktop y Couchbase Community 7.6.1. Las instrucciones suponen que la fase 2 ya fue integrada en `main`. No seguirlas antes del merge si se busca esa versión estable.

**Alcance:** la arquitectura de dos nodos y las pruebas funcionales se verificaron en el equipo de integración. La instalación limpia y la aplicación de esta guía en los equipos de los demás integrantes todavía requieren validación local. No ejecutar todos los bloques de una sola vez: comprobar cada resultado antes de continuar.

## 1. Antes de comenzar

- Tener Git, Docker Desktop iniciado, Python 3.12 y recursos suficientes para dos nodos (Data 1024 MiB por nodo, Index 256 MiB en el principal, además de la memoria del sistema y procesos).
- Trabajar desde la raíz de tu copia del repositorio. No asumir una ruta o nombre de red Docker idéntico al de otro equipo.
- Cerrar FastAPI y detener operaciones de escritura durante la actualización. Mantener Couchbase iniciado para respaldo y verificación.
- No usar `git reset --hard`, `git clean`, `docker compose down -v`, `docker volume prune` ni eliminar contenedores para actualizar.
- No compartir `.env`, contraseñas ni respaldos. Los datos de cada integrante son independientes.

## 2. Actualizar una instalación existente

### 2.1. Actualizar archivos de Git

```powershell
git status -sb
git remote -v
```

Si tienes cambios sin guardar o commits locales no integrados, detenerte y conservarlos en tu rama de trabajo; resolverlos antes de actualizar `main`. No descartar aportes de compañeros.

Si la copia está limpia y `origin` apunta al repositorio correcto:

```powershell
git switch main
git pull --ff-only origin main
git status -sb
```

Si el pull falla por divergencia, no forzarlo. Consultar al equipo. No ejecutar todavía Compose.

### 2.2. Identificar la instalación y registrar datos

```powershell
docker compose config --quiet
docker ps -a --filter name=couchbase-grupo1
docker inspect couchbase-grupo1 --format '{{json .Mounts}}'
docker inspect couchbase-grupo1 --format '{{json .NetworkSettings.Networks}}'
docker volume ls
```

Si el nombre del contenedor es diferente, localizarlo en `docker ps -a` y adaptar los comandos. Abrir http://127.0.0.1:8091; en Servers comprobar cuántos nodos hay y en Buckets verificar `ecommerce_db`. Comprobar el scope y las tres colecciones. Si existe un nodo detenido, no confundirlo con una instalación de un nodo.

En Query Workbench, ejecutar las consultas por separado y guardar los conteos:

```sql
SELECT COUNT(c.cliente_id) AS clientes
FROM `ecommerce_db`.`gestion_pedidos`.`clientes` AS c
WHERE c.cliente_id IS NOT MISSING;

SELECT COUNT(p.producto_id) AS productos
FROM `ecommerce_db`.`gestion_pedidos`.`productos` AS p
WHERE p.producto_id IS NOT MISSING;

SELECT COUNT(p.pedido_id) AS pedidos
FROM `ecommerce_db`.`gestion_pedidos`.`pedidos` AS p
WHERE p.tipo = "pedido";
```

Si alguna consulta falla, diagnosticar antes de avanzar. Los conteos corresponden a documentos de negocio con esos campos; no incluyen metadatos internos. No exigir 100 001 pedidos si tu base tiene otros datos.

### 2.3. Respaldo antes de cambiar infraestructura

Realizar un respaldo lógico completo fuera del repositorio. El equipo de integración empleó `cbbackupmgr` con `--disable-bucket-query` por un error al respaldar metadatos Query. La siguiente variante usa un directorio temporal único dentro del contenedor y lo copia a Windows; verificar disponibilidad de la herramienta y espacio libre antes de comenzar. No ejecutar si tu topología o nombres son distintos sin adaptar el procedimiento.

```powershell
docker exec couchbase-grupo1 /opt/couchbase/bin/cbbackupmgr --help
```

Si no existe la herramienta, obtener las herramientas compatibles de Couchbase o acordar otro procedimiento de respaldo verificable. Si existe, con el servidor saludable:

```powershell
$marca = Get-Date -Format "yyyyMMdd_HHmmss"
$archivo = "/tmp/commerceflow_backup_$marca"
$destino = Join-Path $HOME "Documents/Respaldos-CommerceFlow"
New-Item -ItemType Directory -Force -Path $destino | Out-Null

docker exec couchbase-grupo1 /opt/couchbase/bin/cbbackupmgr config -a $archivo -r commerceflow --disable-bucket-query
```

Comprobar que termina correctamente, luego:

```powershell
docker exec -it couchbase-grupo1 /opt/couchbase/bin/cbbackupmgr backup -a $archivo -r commerceflow -c couchbase://127.0.0.1 -u Administrator
```

Introducir la contraseña cuando se solicite. Si tu clúster anuncia direcciones diferentes o el respaldo falla, detenerte y resolverlo; no seguir con la migración.

```powershell
docker exec couchbase-grupo1 /opt/couchbase/bin/cbbackupmgr info -a $archivo --all
```

Verificar que el respaldo indique `Complete: true` (o equivalente), con los datos y metadatos esperados. Después:

```powershell
docker cp "couchbase-grupo1:$archivo" "$destino"
Get-ChildItem (Join-Path $destino "commerceflow_backup_$marca")
```

Comprobar que la copia está fuera del contenedor y del repositorio, conservarla y registrar los conteos originales. Los metadatos Query de bucket se excluyen; no asumir que incluye todas las configuraciones. La restauración real no se ha probado en el proyecto: ante datos irremplazables, validar la restauración en un entorno separado antes de migrar. No restaurar encima de la base operativa ni continuar con un respaldo parcial.

Referencias: [config](https://docs.couchbase.com/server/7.6/backup-restore/cbbackupmgr-config.html), [backup](https://docs.couchbase.com/server/7.6/backup-restore/cbbackupmgr-backup.html), [info](https://docs.couchbase.com/server/7.6/backup-restore/cbbackupmgr-info.html).

### 2.4. Elegir según la topología existente

**A. Si ya tienes dos nodos:** no crear otro contenedor ni repetir Add Server. Confirmar ambos saludables, una réplica configurada, rebalance terminado y direcciones externas correctas según [replicacion_couchbase.md](replicacion_couchbase.md). Continuar en 2.5. Si existe un nodo detenido, recuperar su estado antes de seguir.

**B. Si solo tienes el nodo original:** conservar el contenedor y volumen actuales. Confirmar que la versión sea 7.6.1 y que solo el nodo principal pertenezca al clúster. Comprobar que no exista un contenedor `couchbase-grupo1-nodo2`, que no exista el volumen `couchbase_grupo1_nodo2_data` (si existe, identificar su contenido; no reutilizarlo a ciegas) y que los puertos 9091 y 21210 estén libres.

```powershell
docker ps -a
docker volume ls
Get-NetTCPConnection -State Listen -LocalPort 9091,21210 -ErrorAction SilentlyContinue
```

Obtener el nombre real de la red del nodo original:

```powershell
docker inspect couchbase-grupo1 --format '{{json .NetworkSettings.Networks}}'
```

Solo si es la red de desarrollo compartida esperada y los requisitos previos se cumplen, sustituir el valor de `$red` por ese nombre. Crear únicamente el segundo contenedor:

```powershell
$red = "REEMPLAZAR_POR_RED_REAL"
docker run -d --name couchbase-grupo1-nodo2 --hostname couchbase-grupo1-nodo2 --network $red -p 127.0.0.1:9091:8091 -p 127.0.0.1:21210:11210 -v couchbase_grupo1_nodo2_data:/opt/couchbase/var couchbase/server:community-7.6.1
```

Si el comando falla, no eliminar contenedores o volúmenes como solución automática. Revisar el error. Si el principal usa una red no compatible con este procedimiento o hay puertos distintos, consultar al equipo antes de continuar.

Comprobar que el nodo 2 inicia. No inicializarlo como clúster independiente. Seguir **los pasos 3 a 6 de la sección 3** de [replicacion_couchbase.md](replicacion_couchbase.md): configurar direcciones externas, añadir el nodo 2 con Data únicamente, habilitar una réplica en el bucket existente y ejecutar Rebalance. No repetir la inicialización del nodo 1, creación del bucket ni carga inicial. No usar las IP internas del equipo de integración: inspeccionar las de tu instalación.

Verificar dos nodos saludables, una réplica, rebalance finalizado y mismos conteos de negocio que antes. Si algo falla, detenerte y diagnosticar; no hacer failover ni eliminar volúmenes para intentar corregirlo.

**C. Si la topología no coincide con A o B:** no aplicar comandos automáticamente. Registrar los nombres, versión, nodos, puertos y volúmenes y coordinar con el equipo.

### 2.5. Crear o comprobar GSI

Desde Query Workbench, inspeccionar:

```sql
SELECT name, state, index_key, bucket_id, scope_id, keyspace_id
FROM system:indexes
WHERE bucket_id = "ecommerce_db"
AND scope_id = "gestion_pedidos"
AND keyspace_id = "pedidos";
```

Comparar las definiciones con [commerceflow_indices_gsi.sql](commerceflow_indices_gsi.sql):

- `idx_pedidos_fecha`
- `idx_pedidos_cliente_fecha`
- `idx_pedidos_estado_fecha`
- `idx_pedidos_cliente_estado_fecha`

Si faltan, ejecutar únicamente las sentencias CREATE correspondientes del archivo, una por una. Si ya existen, comprobar definiciones y estado `online`; no recrearlos. Si tienen el mismo nombre y distinta definición, revisar con el equipo antes de cambiar un índice. No eliminar índices de otros compañeros. Verificar las consultas con EXPLAIN conforme a la metodología experimental.

### 2.6. Actualizar dependencias y ejecutar

Desde la raíz:

```powershell
cd backend
if (-not (Test-Path .venv)) { py -3.12 -m venv .venv }
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip check
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Revisar `.env` localmente y completar credenciales solo si es necesario. Conservar la configuración que funciona. Iniciar:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

En otra terminal situada en la raíz:

```powershell
cd frontend
py -3.12 -m http.server 5500 --bind 127.0.0.1
```

Abrir http://127.0.0.1:5500 y http://127.0.0.1:8000/docs. Si tras rebalance falla la conexión, revisar direcciones externas y reiniciar FastAPI; consultar la guía de replicación antes de cambiar `.env`. Continuar con la sección 4.

## 3. Instalación desde cero

Solo para una máquina sin instalación ni datos previos de CommerceFlow. Esta ruta es propuesta y aún no se ha probado completa desde cero.

1. Instalar Git, Docker Desktop con WSL2 y Python 3.12. Clonar:

   ```powershell
   git clone https://github.com/denisseAlipio/proyecto-nosql-couchbase-grupo1.git
   cd proyecto-nosql-couchbase-grupo1
   git switch main
   ```

2. Confirmar que no hay contenedores/volúmenes anteriores ni puertos ocupados. Seguir los pasos 1–6 de la sección 3 de [replicacion_couchbase.md](replicacion_couchbase.md) para iniciar Compose, configurar el nodo principal, bucket, colecciones, nodo 2, una réplica y rebalance. No exponer los puertos de Couchbase a Internet.
3. En Web Console → Documents, insertar los cuatro JSON iniciales con las claves exactas de la tabla (solo si no existen).

   | Colección | Document ID | Archivo desde la raíz |
   |---|---|---|
   | clientes | `cliente::CLI-001` | `datos/cliente_CLI-001.json` |
   | productos | `producto::PROD-001` | `datos/producto_PROD-001.json` |
   | productos | `producto::PROD-002` | `datos/producto_PROD-002.json` |
   | pedidos | `pedido::ORD-001` | `datos/pedido_ORD-001.json` |

4. Probar `sql/01_consulta_por_clave.sqlpp`. Con estos cuatro documentos es posible comenzar una demostración básica.
5. **Opcional, para evaluar volumen:** instalar `scripts/requirements.txt` y seguir el orden documentado en [scripts/README.md](../scripts/README.md): generar clientes, generar pedidos y diversificar. Ejecutar solo en la base de prueba vacía salvo los cuatro iniciales y verificar cada resultado. Se esperan 100 clientes, 2 productos y 100 000 pedidos si se reproducen las condiciones originales; los 100 001 del entorno de integración incluyen un pedido posterior no distribuido en Git. No repetir cargas sobre bases existentes.
6. Crear y comprobar GSI según 2.5; instalar dependencias y arrancar según 2.6. Ejecutar sección 4.

Si se necesita reproducir exactamente la base experimental, coordinar un respaldo compatible y autorizado fuera de Git. No confundir los JSON de muestra con una copia del clúster.

## 4. Validación local no destructiva

Desde una terminal distinta, con la API en ejecución:

```powershell
$pruebas = @(
    @{Ruta="/"; Esperado=200},
    @{Ruta="/salud"; Esperado=200},
    @{Ruta="/clientes?limite=5"; Esperado=200},
    @{Ruta="/productos?limite=5"; Esperado=200},
    @{Ruta="/pedidos?limite=20"; Esperado=200},
    @{Ruta="/pedidos/ORD-001"; Esperado=200},
    @{Ruta="/dashboard/resumen"; Esperado=200},
    @{Ruta="/pedidos?cliente_id=CLI-TEST-077&estado=pagado"; Esperado=200},
    @{Ruta="/pedidos?fecha_desde=2026-11-01T00:00:00-05:00&fecha_hasta=2026-11-30T23:59:59-05:00"; Esperado=200},
    @{Ruta="/pedidos?fecha_desde=fecha-invalida"; Esperado=400},
    @{Ruta="/pedidos/ORD-VALIDACION-NOEXISTE"; Esperado=404},
    @{Ruta="/pedidos?limite=101"; Esperado=422}
)
$superadas = 0
foreach ($p in $pruebas) {
    $codigo = curl.exe --noproxy "*" -sS -o NUL -w "%{http_code}" --max-time 20 "http://127.0.0.1:8000$($p.Ruta)"
    if ($codigo -eq [string]$p.Esperado) {
        $superadas++
        Write-Host "OK | HTTP $codigo | $($p.Ruta)"
    } else {
        Write-Host "ERROR | HTTP $codigo | $($p.Ruta)"
    }
}
Write-Host "Pruebas superadas: $superadas/$($pruebas.Count)"
```

La prueba de ORD-001 supone que se conservó o insertó el documento inicial. La consulta por CLI-TEST-077 puede devolver una lista vacía si no se cargaron datos masivos; HTTP 200 no certifica que existan coincidencias. Comprobar también el contenido del dashboard y filtros con datos reales de tu instalación.

Lista de cierre:

- [ ] `pip check` sin dependencias incompatibles.
- [ ] 12/12 comprobaciones HTTP (o documentar cualquier diferencia justificada).
- [ ] Dos nodos saludables, una réplica, sin rebalance pendiente.
- [ ] Cuatro GSI de pedidos online con definiciones correctas.
- [ ] Conteos de negocio conservados respecto a la instalación previa.
- [ ] Panel, clientes, productos y pedidos visibles en el frontend; paginación funcional.
- [ ] `.env` y respaldos fuera del control de versiones.

## 5. Uso diario y límites

Para instalaciones existentes, iniciar los contenedores por sus nombres reales con Docker Desktop o `docker start`, sin recrearlos. Esperar a que el clúster esté saludable antes de arrancar la API. Detener primero FastAPI y cerrar operaciones antes de parar los contenedores. No ejecutar Compose up/down sobre el clúster de integración mixto (nodo 1 de Compose, nodo 2 de docker run).

Los datos locales no se sincronizan mediante Git. No ejecutar generadores cada vez que actualices código. Los pedidos anteriores no se modifican retroactivamente ni se recalcula su stock. No se garantiza failover automático, alta disponibilidad integral ni recuperación de un fallo físico. Ver [resultados experimentales](resultados_experimentales/README.md) y [OBS-001](OBS-001_fechas_sinteticas.md).

Referencias: [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/), [redes Docker Compose](https://docs.docker.com/compose/how-tos/networking/), [Couchbase: añadir nodo y rebalance](https://docs.couchbase.com/server/7.6/manage/manage-nodes/add-node-and-rebalance.html), [direcciones alternativas](https://docs.couchbase.com/server/7.6/rest-api/rest-set-up-alternate-address.html).
