# CommerceFlow — Gestión de pedidos NoSQL (Grupo 1)

Proyecto universitario de Sistema de Gestión de Bases de Datos. Sistema de pedidos para comercio electrónico con Couchbase Server Community 7.6.1, FastAPI (Python 3.12) y frontend HTML, CSS y JavaScript.

## Inicio rápido: elige tu situación

| Situación | Instrucciones |
|---|---|
| Ya tienes el proyecto instalado | [Actualizar sin perder datos](documentacion/GUIA_ACTUALIZACION.md#2-actualizar-una-instalación-existente) |
| Instalación nueva | [Instalar desde cero](documentacion/GUIA_ACTUALIZACION.md#3-instalación-desde-cero) |
| Solo ejecutar la aplicación | [Backend](backend/README.md) y [frontend](frontend/README.md) |
| Reproducir pruebas | [Scripts](scripts/README.md) y [resultados](documentacion/resultados_experimentales/README.md) |

**No ejecutar `docker compose up` o `down` sobre una instalación existente sin revisar la topología.** No eliminar contenedores ni volúmenes. Git no descarga bases de datos, índices instalados ni configuraciones internas de Couchbase. No copiar `.env` encima de uno existente.

## Arquitectura y avance de la fase 2

```text
Navegador :5500 --> FastAPI :8000 --> Couchbase
                                      |-- Nodo 1: Data, Query, Index
                                      |-- Nodo 2: Data (misma red Docker)
```

- Bucket `ecommerce_db`, scope `gestion_pedidos`, colecciones `clientes`, `productos`, `pedidos`.
- Nodo 1: administración 8091, KV 11210, Query 8093. Nodo 2: administración 9091, KV 21210.
- Una réplica por vBucket en la instalación de integración; dos nodos en el mismo equipo.
- CRUD de clientes y productos, pedidos con múltiples ítems, pagos y envíos simulados, estados pendiente, pagado, preparado, enviado y entregado.
- Descuento de stock transaccional, control de concurrencia, validación de entradas, filtros cronológicos, paginación y consultas SQL++ con REQUEST_PLUS.
- Cuatro GSI para pedidos, pruebas de rendimiento, consistencia y recuperación explícita desde réplica.
- Swagger: http://127.0.0.1:8000/docs; frontend: http://127.0.0.1:5500.

## Resultados del equipo de integración

| Indicador | Resultado observado |
|---|---|
| Datos de negocio | 100 clientes, 2 productos, 100 001 pedidos |
| Consultas medidas | 6; 10 mediciones por consulta y escenario |
| Media sin / con GSI | 1225.973 / 44.062 ms |
| Reducción de la media | 96.41 % |
| Lecturas inmediatas correctas (REQUEST_PLUS / NOT_BOUNDED) | 30/30 y 0/30 en el ensayo realizado |
| Documentos temporales con réplica idéntica | 4/4 |
| Regresión final HTTP | 12/12 |

Estos resultados corresponden al entorno de integración, no garantizan los mismos tiempos o conteos en otros equipos. No hay pruebas de carga concurrente a gran escala. El repositorio no contiene la base de datos real ni un respaldo completo del clúster.

## Organización

- [`backend/`](backend/README.md): API, dependencias y plantilla de entorno.
- [`frontend/`](frontend/README.md): interfaz web y ejecución.
- `datos/`: cuatro JSON iniciales reconstruidos, no exportaciones del clúster.
- `sql/`: consultas de ejemplo y verificación de carga.
- [`scripts/`](scripts/README.md): generación de datos y experimentos.
- [`documentacion/`](documentacion/README.md): guías, evidencias y resultados.
- `docker-compose.yml`: definición de dos nodos; requiere configuración manual de Couchbase.

## Límites y trabajo pendiente

No hay autenticación de usuarios, pasarela real de pago, cancelación de pedidos ni reposición por cancelación. No exponer a Internet. No se demostró failover automático ni alta disponibilidad integral: Query e Index están solo en el nodo principal y ambos nodos comparten equipo físico. La instalación desde cero con el Compose actualizado y la restauración de respaldo no han sido probadas. Se conserva la anomalía temporal del conjunto sintético original (ver [OBS-001](documentacion/OBS-001_fechas_sinteticas.md)).

La fase 3 corresponde a mejoras del frontend; la fase 4, a pruebas finales, informe y exposición.

Informe técnico de trabajo: https://docs.google.com/document/d/1mPGRGYT35EhXcpQeJiJSocS9FQdd3B5nwZmqSSTlLy0/edit

**Nunca publicar contraseñas, `.env`, respaldos sensibles ni volúmenes Docker.**
