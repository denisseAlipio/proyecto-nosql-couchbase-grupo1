# Documentación y evidencias — CommerceFlow

## Guías

- [Guía de instalación y actualización](GUIA_ACTUALIZACION.md): escenarios con uno o dos nodos, instalación nueva y comprobaciones.
- [Replicación Couchbase](replicacion_couchbase.md): arquitectura, configuración y alcance de las pruebas.
- [Índices GSI](commerceflow_indices_gsi.sql): definiciones SQL++.
- [Resultados experimentales](resultados_experimentales/README.md): metodología y cinco archivos JSON de planes, rendimiento y consistencia.
- [OBS-001: fechas sintéticas](OBS-001_fechas_sinteticas.md): limitación conocida del generador y preservación de datos.

## Evidencias

Las capturas incorporadas al repositorio documentan el entorno de integración: contenedores, colecciones, consultas, mejoras funcionales, GSI, planes, rendimiento, consistencia y replicación. Consultar las capturas y los commits correspondientes; no se necesitan repetir en cada equipo si solo se desea actualizar el código.

Para nuevas evidencias, conservar capturas legibles, indicar operación, resultado y fecha; no exponer credenciales ni datos personales reales. Distinguir resultados observados de instrucciones propuestas.

La restauración del respaldo y el despliegue Compose desde cero siguen sin prueba real. No presentar recuperación explícita desde réplica como failover automático ni como alta disponibilidad completa.
