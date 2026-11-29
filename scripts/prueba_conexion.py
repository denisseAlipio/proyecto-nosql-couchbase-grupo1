from datetime import timedelta
from getpass import getpass
from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions

password = getpass("Contrasena de Couchbase: ")

auth = PasswordAuthenticator("Administrator", password)

cluster = Cluster(
    "couchbase://127.0.0.1",
    ClusterOptions(auth)
)

cluster.wait_until_ready(timedelta(seconds=15))

bucket = cluster.bucket("ecommerce_db")
scope = bucket.scope("gestion_pedidos")
collection = scope.collection("clientes")

resultado = collection.get("cliente::CLI-001")

print("Conexion exitosa con Couchbase")
print("Bucket: ecommerce_db")
print("Scope: gestion_pedidos")
print("Coleccion: clientes")
print("Documento recuperado:")
print(resultado.content_as[dict])