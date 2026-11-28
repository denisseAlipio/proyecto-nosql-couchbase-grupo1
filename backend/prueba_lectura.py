"""Prueba de lectura no destructiva; ejecutar con el servidor iniciado."""
import json
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

BASE = "http://127.0.0.1:8000"
RUTAS = (
    "/salud",
    "/clientes/CLI-001",
    "/productos/PROD-001",
    "/pedidos/ORD-001",
    "/pedidos?cliente_id=CLI-001&limite=2",
    "/dashboard/resumen",
)

for ruta in RUTAS:
    try:
        with urlopen(BASE + ruta, timeout=15) as respuesta:
            datos = json.load(respuesta)
            detalle = (
                f"{len(datos)} elementos" if isinstance(datos, list) else
                ", ".join(list(datos)[:4])
            )
            print(f"OK {respuesta.status} {ruta}: {detalle}")
    except (HTTPError, URLError, TimeoutError, ValueError) as error:
        print(f"ERROR {ruta}: {error}")
