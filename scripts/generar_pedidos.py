from datetime import datetime, timedelta
from getpass import getpass
from copy import deepcopy
from time import perf_counter
import random

from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions

auth = PasswordAuthenticator(
    "Administrator",
    getpass("Contrasena de Couchbase: ")
)

cluster = Cluster(
    "couchbase://127.0.0.1",
    ClusterOptions(auth)
)

cluster.wait_until_ready(timedelta(seconds=15))

scope = cluster.bucket("ecommerce_db").scope("gestion_pedidos")
pedidos = scope.collection("pedidos")

plantilla = pedidos.get("pedido::ORD-001").content_as[dict]

random.seed(42)

fecha_base = datetime.fromisoformat(
    "2026-01-01T08:00:00-05:00"
)

inicio = perf_counter()

print("\nIniciando generacion masiva de pedidos...\n")

for i in range(2, 100001):

    pedido = deepcopy(plantilla)

    pedido_id = f"ORD-TEST-{i:06d}"

    fecha = fecha_base + timedelta(
        days=random.randint(0, 364),
        minutes=random.randint(0, 1439)
    )

    pedido["pedido_id"] = pedido_id
    pedido["fecha_creacion"] = fecha.isoformat()
    pedido["estado_actual"] = "pendiente"

    for item in pedido["items"]:
        item["cantidad"] = random.randint(1, 5)
        item["subtotal"] = round(
            item["cantidad"] * item["precio_unitario"], 2
        )

    pedido["total"] = round(
        sum(item["subtotal"] for item in pedido["items"]), 2
    )

    pedido["historial_estados"] = [
        {
            "estado": "pendiente",
            "fecha": fecha.isoformat()
        }
    ]

    pedidos.upsert(f"pedido::{pedido_id}", pedido)

    if i % 5000 == 0:
        print(f"Progreso: {i:,} / 100,000 pedidos")

fin = perf_counter()

print("\nGENERACION FINALIZADA")
print("Pedidos de prueba procesados: 99,999")
print("Total esperado: 100,000 pedidos")
print(f"Tiempo total: {fin - inicio:.2f} segundos")