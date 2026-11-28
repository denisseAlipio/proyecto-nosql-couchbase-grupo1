
import os
from pathlib import Path
from functools import lru_cache
from datetime import timedelta

from dotenv import load_dotenv
from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions

load_dotenv(Path(__file__).with_name(".env"))

@lru_cache(maxsize=1)
def obtener_coleccion_pedidos():
    usuario = os.environ["CB_USERNAME"]
    contrasena = os.environ["CB_PASSWORD"]
    conexion = os.getenv("CB_CONNSTR", "couchbase://127.0.0.1")

    autenticacion = PasswordAuthenticator(
        usuario, contrasena
    )

    cluster = Cluster.connect(
        conexion,
        ClusterOptions(autenticacion)
    )

    cluster.wait_until_ready(timedelta(seconds=10))

    bucket = cluster.bucket(
        os.getenv("CB_BUCKET", "ecommerce_db")
    )
    scope = bucket.scope(
        os.getenv("CB_SCOPE", "gestion_pedidos")
    )

    return scope.collection("pedidos")
