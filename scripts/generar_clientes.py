from datetime import datetime, timedelta, timezone
from getpass import getpass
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

for i in range(2, 101):

    cliente_id = f"CLI-TEST-{i:03d}"

    cliente = {
        "tipo": "cliente",
        "cliente_id": cliente_id,
        "nombre": f"Cliente de prueba {i}",
        "email": f"cliente{i}@example.com",
        "telefono": "900000000",
        "direccion": "Trujillo, Peru",
        "fecha_registro": datetime(
            2025, 12, 1, tzinfo=timezone.utc
        ).isoformat(),
        "activo": True
    }

    clientes.upsert(f"cliente::{cliente_id}", cliente)

print("99 clientes de prueba procesados correctamente")
print("Total esperado: 100 clientes")