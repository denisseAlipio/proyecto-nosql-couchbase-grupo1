"""Conexión única a Couchbase y acceso a las tres colecciones del proyecto."""
import os
from datetime import timedelta
from functools import lru_cache
from pathlib import Path

from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))

COLECCIONES = frozenset({"clientes", "productos", "pedidos"})


@lru_cache(maxsize=1)
def obtener_cluster():
    """Permite reutilizar el clúster y acceder a las transacciones."""
    usuario = os.environ["CB_USERNAME"]
    contrasena = os.environ["CB_PASSWORD"]
    conexion = os.getenv("CB_CONNSTR", "couchbase://127.0.0.1")

    cluster = Cluster.connect(
        conexion,
        ClusterOptions(PasswordAuthenticator(usuario, contrasena)),
    )
    cluster.wait_until_ready(timedelta(seconds=10))
    return cluster


@lru_cache(maxsize=1)
def obtener_scope():
    cluster = obtener_cluster()
    bucket = cluster.bucket(os.getenv("CB_BUCKET", "ecommerce_db"))
    return bucket.scope(os.getenv("CB_SCOPE", "gestion_pedidos"))


@lru_cache(maxsize=3)
def obtener_coleccion(nombre: str):
    if nombre not in COLECCIONES:
        raise ValueError("Colección no autorizada")
    return obtener_scope().collection(nombre)


def obtener_coleccion_pedidos():
    """Mantiene compatibilidad con la primera versión de la API."""
    return obtener_coleccion("pedidos")
