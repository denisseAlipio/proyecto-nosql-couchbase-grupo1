# Scripts para reproducir la carga de 100 000 pedidos

> **Origen:** implementación reconstruida a partir de la estructura JSON del repositorio y de los resultados documentados en el informe. **No son copias verificadas de los archivos originales** que se ejecutaron en el equipo de pruebas. Los tiempos y distribuciones obtenidos pueden ser diferentes.

## Archivos

- `generar_pedidos.py`: toma `pedido::ORD-001` como plantilla, lo conserva y genera hasta `pedido::ORD-100000` mediante el SDK Python de Couchbase. Por defecto solo muestra una vista previa.
- `diversificar_pedidos.py`: reparte los documentos generados entre 100 identificadores de cliente y cinco estados. Conserva el pedido original. Usa una semilla fija para reproducibilidad.
- `../sql/verificar_carga_100k.sqlpp`: consultas para confirmar el total, los clientes distintos y la distribución de estados.

## Requisitos

- Python 3.10+ y `pip install -r requirements.txt`.
- Couchbase Server operativo, bucket `ecommerce_db`, scope `gestion_pedidos`, colección `pedidos`.
- Documento de plantilla `pedido::ORD-001` ya insertado.
- Configurar `CB_USER` y `CB_PASSWORD` localmente; opcionalmente `CB_CONNSTR`, `CB_BUCKET`, `CB_SCOPE`, `CB_COLLECTION`. **Nunca subir credenciales reales**.

## Ejecución

```powershell
$env:CB_USER = "Administrator"
$env:CB_PASSWORD = "<contraseña-local>"
python scripts/generar_pedidos.py --total 100000
python scripts/generar_pedidos.py --total 100000 --execute
python scripts/diversificar_pedidos.py --total 100000 --seed 42 --execute
```

**Precaución:** ambos scripts usan `upsert` y pueden reemplazar documentos con los mismos IDs. Usarlos solamente en una base de **prueba**, no sobre la base de producción ni sobre la ejecución original sin respaldo. La diversificación requiere que existan todos los IDs de la carga previa. Los scripts no crean documentos en `clientes`; si se necesita integridad referencial lógica, deberán existir los 100 IDs de cliente.

## Evidencias históricas del informe

La sesión anterior reportó 99 999 documentos sintéticos cargados en 73,04 s (además del original), luego 99 999 actualizados en 129,19 s. Se verificaron 100 000 pedidos, 100 clientes distintos y distribución por estado. Estos resultados pertenecen a **otra ejecución anterior**, no se han reproducido usando los archivos reconstruidos de esta rama.
