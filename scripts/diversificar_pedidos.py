from datetime import datetime, timedelta
from getpass import getpass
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
clientes = scope.collection("clientes")
pedidos = scope.collection("pedidos")

random.seed(42)

estados = [
    "pendiente",
    "pagado",
    "preparado",
    "enviado",
    "entregado"
]

# Cargar clientes existentes
lista_clientes = []

for i in range(1, 101):
    cliente_id = "CLI-001" if i == 1 else f"CLI-TEST-{i:03d}"

    cliente = clientes.get(
        f"cliente::{cliente_id}"
    ).content_as[dict]

    lista_clientes.append(cliente)

inicio = perf_counter()

print("\nDiversificando pedidos existentes...\n")

for i in range(2, 100001):

    pedido_id = f"ORD-TEST-{i:06d}"
    clave = f"pedido::{pedido_id}"

    pedido = pedidos.get(clave).content_as[dict]

    cliente = random.choice(lista_clientes)
    nivel = random.randint(0, 4)
    estado = estados[nivel]

    fecha = datetime.fromisoformat(
        pedido["fecha_creacion"]
    )

    pedido["cliente_id"] = cliente["cliente_id"]

    pedido["cliente_resumen"] = {
        "nombre": cliente["nombre"],
        "email": cliente["email"]
    }

    pedido["estado_actual"] = estado

    pedido["historial_estados"] = [
        {
            "estado": estados[j],
            "fecha": (
                fecha + timedelta(hours=j)
            ).isoformat()
        }
        for j in range(nivel + 1)
    ]

    pedido["pago"] = {
        "metodo": "tarjeta" if nivel >= 1 else None,
        "transaccion_id": f"TX-{i:06d}" if nivel >= 1 else None,
        "estado": "pagado" if nivel >= 1 else "pendiente",
        "fecha": (
            fecha + timedelta(hours=1)
        ).isoformat() if nivel >= 1 else None
    }

    pedido["envio"] = {
        "direccion": cliente["direccion"],
        "courier": "Courier de prueba" if nivel >= 3 else None,
        "tracking": f"TRK-{i:06d}" if nivel >= 3 else None,
        "estado": estado if nivel >= 3 else "pendiente"
    }

    pedidos.replace(clave, pedido)

    if i % 5000 == 0:
        print(f"Progreso: {i:,} / 100,000 pedidos")

fin = perf_counter()

print("\nDIVERSIFICACION FINALIZADA")
print("Pedidos sinteticos actualizados: 99,999")
print("Pedido original conservado")
print(f"Tiempo total: {fin - inicio:.2f} segundos")