
from fastapi import FastAPI, HTTPException
from couchbase.exceptions import (
    CouchbaseException,
    DocumentNotFoundException
)
from db import obtener_coleccion_pedidos

app = FastAPI(
    title="API Ecommerce Couchbase",
    description="Sistema de gestión de pedidos y transacciones",
    version="1.0.0"
)

@app.get("/")
def inicio():
    return {"mensaje": "API Ecommerce funcionando"}

@app.get("/salud")
def verificar_salud():
    return {"estado": "OK", "servicio": "FastAPI"}

@app.get("/pedidos/{pedido_id}")
def obtener_pedido(pedido_id: str):
    try:
        coleccion = obtener_coleccion_pedidos()
        resultado = coleccion.get(f"pedido::{pedido_id}")
        return resultado.content_as[dict]

    except DocumentNotFoundException:
        raise HTTPException(
            status_code=404,
            detail="Pedido no encontrado"
        )

    except CouchbaseException:
        raise HTTPException(
            status_code=503,
            detail="No se pudo consultar Couchbase"
        )
