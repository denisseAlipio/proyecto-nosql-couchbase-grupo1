"""Recreación reproducible de la carga de pedidos sintéticos del proyecto.

NO es el archivo original ejecutado durante las pruebas documentadas.
Por seguridad, únicamente escribe en Couchbase con --execute.
"""
import argparse
import copy
import os
import time
from datetime import timedelta

from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions


def conectar():
    usuario = os.environ.get("CB_USER")
    clave = os.environ.get("CB_PASSWORD")
    if not usuario or not clave:
        raise SystemExit("Faltan las variables de entorno CB_USER y CB_PASSWORD")
    host = os.environ.get("CB_CONNSTR", "couchbase://127.0.0.1")
    cluster = Cluster.connect(
        host, ClusterOptions(PasswordAuthenticator(usuario, clave))
    )
    cluster.wait_until_ready(timedelta(seconds=30))
    bucket = cluster.bucket(os.environ.get("CB_BUCKET", "ecommerce_db"))
    scope = bucket.scope(os.environ.get("CB_SCOPE", "gestion_pedidos"))
    return cluster, scope.collection(os.environ.get("CB_COLLECTION", "pedidos"))


def main():
    parser = argparse.ArgumentParser(description="Cargar hasta 100 000 pedidos")
    parser.add_argument("--total", type=int, default=100000)
    parser.add_argument(
        "--execute", action="store_true",
        help="Confirmar escritura en Couchbase (se usa upsert).",
    )
    args = parser.parse_args()
    if args.total < 1:
        parser.error("--total debe ser mayor que cero")
    if not args.execute:
        print("Vista previa: se prepararía una carga total de", args.total, "pedidos.")
        print("Se conserva pedido::ORD-001; para escribir agregar --execute.")
        return

    cluster, pedidos = conectar()
    try:
        plantilla = pedidos.get("pedido::ORD-001").content_as[dict]
        inicio = time.perf_counter()
        for n in range(2, args.total + 1):
            pedido = copy.deepcopy(plantilla)
            identificador = f"ORD-{n:06d}"
            pedido["pedido_id"] = identificador
            # Mantener el esquema (items, total, pago, envio e historial).
            pedidos.upsert(f"pedido::{identificador}", pedido)
            if n % 10000 == 0:
                print(f"Procesados {n - 1:,} pedidos sintéticos")
        duracion = time.perf_counter() - inicio
        print(f"Pedidos sintéticos procesados: {args.total - 1:,}")
        print(f"Duración: {duracion:.2f} s. Verificar el total con SQL++.")
    finally:
        cluster.close()


if __name__ == "__main__":
    main()
