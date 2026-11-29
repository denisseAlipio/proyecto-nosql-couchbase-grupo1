"""Recreación reproducible de la diversificación de pedidos del proyecto.

Conserva el documento pedido::ORD-001. Requiere primero la carga masiva.
NO es el archivo original ejecutado en la prueba del informe.
"""
import argparse
import os
import random
import time
from datetime import timedelta

from couchbase.auth import PasswordAuthenticator
from couchbase.cluster import Cluster
from couchbase.options import ClusterOptions

ESTADOS = ("pendiente", "pagado", "preparado", "enviado", "entregado")


def conectar():
    usuario = os.environ.get("CB_USER")
    clave = os.environ.get("CB_PASSWORD")
    if not usuario or not clave:
        raise SystemExit("Configurar CB_USER y CB_PASSWORD")
    cluster = Cluster.connect(
        os.environ.get("CB_CONNSTR", "couchbase://127.0.0.1"),
        ClusterOptions(PasswordAuthenticator(usuario, clave)),
    )
    cluster.wait_until_ready(timedelta(seconds=30))
    bucket = cluster.bucket(os.environ.get("CB_BUCKET", "ecommerce_db"))
    return cluster, bucket.scope(os.environ.get("CB_SCOPE", "gestion_pedidos")).collection(
        os.environ.get("CB_COLLECTION", "pedidos")
    )


def main():
    parser = argparse.ArgumentParser(description="Distribuir pedidos entre clientes y estados")
    parser.add_argument("--total", type=int, default=100000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--execute", action="store_true", help="Confirmar cambios en Couchbase")
    args = parser.parse_args()
    if args.total < 1:
        parser.error("--total debe ser mayor que cero")
    if not args.execute:
        print("Vista previa: se modificarían", max(args.total - 1, 0), "pedidos.")
        print("Para escribir agregar --execute; se conserva ORD-001.")
        return

    aleatorio = random.Random(args.seed)
    cluster, pedidos = conectar()
    try:
        inicio = time.perf_counter()
        for n in range(2, args.total + 1):
            clave = f"pedido::ORD-{n:06d}"
            doc = pedidos.get(clave).content_as[dict]
            cliente = f"CLI-{aleatorio.randint(1, 100):03d}"
            estado = aleatorio.choice(ESTADOS)
            doc["cliente_id"] = cliente
            # No se inventan datos personales del cliente dentro del resumen.
            doc.pop("cliente_resumen", None)
            doc["estado_actual"] = estado
            fecha = doc.get("fecha_creacion")
            doc["historial_estados"] = [{"estado": estado, "fecha": fecha}]
            if isinstance(doc.get("pago"), dict):
                doc["pago"]["estado"] = "pendiente" if estado == "pendiente" else "pagado"
            if isinstance(doc.get("envio"), dict):
                doc["envio"]["estado"] = (
                    "entregado" if estado == "entregado"
                    else "enviado" if estado == "enviado"
                    else "pendiente"
                )
            pedidos.upsert(clave, doc)
            if n % 10000 == 0:
                print(f"Diversificados {n - 1:,} pedidos")
        print(f"Finalizado en {time.perf_counter() - inicio:.2f} s.")
        print("Ejecutar las consultas de verificación SQL++.")
    finally:
        cluster.close()


if __name__ == "__main__":
    main()
