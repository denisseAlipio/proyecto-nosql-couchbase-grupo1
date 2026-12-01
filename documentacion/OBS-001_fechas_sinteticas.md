# OBS-001 — Fechas de los pedidos sintéticos

## Diagnóstico

Consulta realizada el 30 de noviembre de 2026 (horario peruano, UTC−5), sobre `ecommerce_db.gestion_pedidos.pedidos`, filtrando `pedido_id LIKE "ORD-TEST-%"`.

| Indicador | Resultado |
|---|---:|
| Pedidos sintéticos | 99 999 |
| Fechas de creación convertibles mediante STR_TO_MILLIS | 99 999 |
| Fecha mínima (UTC−5) | 2026-01-01T08:00:00-05:00 |
| Fecha máxima (UTC−5) | 2027-01-01T07:58:00-05:00 |
| Fechas posteriores al instante de consulta | 8 724 |
| Fechas desde el 1 de enero de 2027 (UTC−5) | 104 |

Los 104 pedidos de 2027 forman parte de los 8 724 futuros; no deben sumarse. El número de pedidos futuros depende del instante de consulta. Una fecha convertible no garantiza por sí sola la validez de todos los eventos de su historial.

## Causa

`scripts/generar_pedidos.py` usa como base `2026-01-01T08:00:00-05:00` y añade entre 0 y 364 días y entre 0 y 1439 minutos. El máximo teórico es `2027-01-01T07:59:00-05:00`. Por tanto, el conjunto simula fechas de todo el año, con un desbordamiento no intencional del límite de 2026.

`scripts/diversificar_pedidos.py` lee la fecha de creación existente sin cambiarla y genera los eventos de estado a intervalos de una hora, hasta cuatro horas después. La fecha de pago, si existe, se establece una hora después de la creación. Estos eventos pueden superar el límite temporal de creación; no se ha cuantificado aquí el número de eventos fuera del periodo.

## Decisión para la campaña experimental

Conservar los datos existentes y los scripts históricos para mantener la trazabilidad de los resultados de `resultados_experimentales/`. No regenerar ni actualizar masivamente los pedidos de la instancia operativa. Esta observación se documenta como limitación conocida; no se afirma que los datos ni el generador histórico hayan sido corregidos. Las fechas futuras no son transacciones comerciales reales y no demuestran un fallo del registro normal de pedidos mediante la API.

## Corrección recomendada para futuras cargas aisladas

Si el objetivo es simular exclusivamente fechas de creación del año 2026, en una copia del generador cambiar la base a `2026-01-01T00:00:00-05:00` y conservar los rangos de días y minutos. El máximo teórico será `2026-12-31T23:59:00-05:00`. Esta corrección se limita a la creación del pedido.

Si el objetivo es que toda la historia del pedido sea anterior a un corte temporal fijo, definir explícitamente un inicio y un corte con zona horaria; limitar la fecha de creación a dicho corte menos cuatro horas antes de diversificar. Para mantener el año 2026 como límite, usar como corte el menor entre el cierre del año y la fecha de referencia elegida. Validar que el intervalo resultante no esté vacío. Registrar el corte, la semilla y la versión del generador para que la nueva campaña sea reproducible.

Estas recomendaciones no se han ejecutado en el clúster actual. Una carga distinta requerirá su propia línea base de rendimiento. Los scripts originales emplean `upsert` y `replace`, por lo que deben ejecutarse solamente en un entorno aislado y preparado para ello.

## Estado

Diagnóstico confirmado y limitación documentada. Corrección del generador y regeneración de datos no aplicadas, deliberadamente, para conservar la campaña experimental histórica.
