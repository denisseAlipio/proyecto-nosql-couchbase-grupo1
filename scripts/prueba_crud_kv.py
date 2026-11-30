from datetime import timedelta, datetime, timezone
from getpass import getpass
from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions
from couchbase.exceptions import DocumentNotFoundException

auth = PasswordAuthenticator(
    "Administrator",
    getpass("Contrasena de Couchbase: ")
)

cluster = Cluster(
    "couchbase://127.0.0.1",
    ClusterOptions(auth)
)

cluster.wait_until_ready(timedelta(seconds=15))

collection = cluster.bucket("ecommerce_db").scope(
    "gestion_pedidos"
).collection("clientes")

clave = "cliente::CLI-KV-001"

cliente = {
    "tipo": "cliente",
    "cliente_id": "CLI-KV-001",
    "nombre": "Cliente prueba KV",
    "email": "kv@example.com",
    "telefono": "900000000",
    "direccion": "Trujillo, Peru",
    "fecha_registro": datetime.now(timezone.utc).isoformat(),
    "activo": True
}

# CREATE
collection.insert(clave, cliente)
print("\n[CREATE] Documento insertado correctamente")

# READ
resultado = collection.get(clave)
print("\n[READ]", resultado.content_as[dict])

# UPDATE
cliente["nombre"] = "Cliente KV actualizado"
cliente["activo"] = False
collection.replace(clave, cliente)
print("\n[UPDATE]", collection.get(clave).content_as[dict])

# DELETE
collection.remove(clave)
print("\n[DELETE] Documento eliminado correctamente")

# VERIFICACION
try:
    collection.get(clave)
except DocumentNotFoundException:
    print("\n[OK] Se confirmo la eliminacion del documento")

print("\nPRUEBAS CRUD KV FINALIZADAS")