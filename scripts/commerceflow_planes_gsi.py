"""Exporta los planes EXPLAIN de las seis consultas del backend CommerceFlow.
Ejecutar desde la raiz del repositorio con el Python del entorno backend.
Solo lectura; no crea indices ni cambia documentos.
"""
import argparse
import json
import sys
from datetime import datetime
from pathlib import Path
from datetime import timedelta

from couchbase.n1ql import QueryScanConsistency
from couchbase.options import QueryOptions

raiz = Path.cwd()
if not (raiz / 'backend' / 'db.py').is_file():
    raise SystemExit('Ejecuta el script desde la raiz del repositorio CommerceFlow.')
sys.path.insert(0, str(raiz / 'backend'))
from db import obtener_scope

BASE = ('SELECT p.pedido_id, p.cliente_id, p.fecha_creacion, '
        'p.estado_actual, p.total, p.moneda FROM pedidos p')
ORDEN = (' ORDER BY STR_TO_MILLIS(p.fecha_creacion) DESC, p.pedido_id DESC'
         ' LIMIT $limite OFFSET $desplazamiento')
CLIENTE = 'p.cliente_id = $cliente_id'
ESTADO = 'p.estado_actual = $estado'
FECHA = ('STR_TO_MILLIS(p.fecha_creacion) >= STR_TO_MILLIS($desde) '
         'AND STR_TO_MILLIS(p.fecha_creacion) <= STR_TO_MILLIS($hasta)')
PAGINA = {'limite': 20, 'desplazamiento': 0}
PC = {'cliente_id': 'CLI-TEST-077'}
PE = {'estado': 'pagado'}
# Noviembre en Peru, expresado en UTC; extremo superior con precision de ms.
PF = {'desde': '2026-11-01T05:00:00+00:00',
      'hasta': '2026-12-01T04:59:59.999000+00:00'}

def listado(filtro='', params=None):
    return BASE + (' WHERE ' + filtro if filtro else '') + ORDEN, {**PAGINA, **(params or {})}

CONSULTAS = {
    'Q01': listado(),
    'Q02': listado(CLIENTE, PC),
    'Q03': listado(ESTADO, PE),
    'Q04': listado(FECHA, PF),
    'Q05': listado(' AND '.join([CLIENTE, ESTADO, FECHA]), {**PC, **PE, **PF}),
    'Q06': ('SELECT p.estado_actual AS estado, COUNT(1) AS cantidad '
            'FROM pedidos p GROUP BY p.estado_actual', {}),
}

def nodos(obj):
    if isinstance(obj, dict):
        if '#operator' in obj:
            yield obj
        for valor in obj.values():
            yield from nodos(valor)
    elif isinstance(obj, list):
        for valor in obj:
            yield from nodos(valor)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--fase', choices=['sin_gsi', 'con_gsi'], required=True)
    args = parser.parse_args()
    destino = raiz.parent / 'Respaldos-CommerceFlow' / f'planes_{args.fase}.json'
    if destino.exists():
        raise SystemExit(f'Ya existe {destino}. Conserva ese archivo y renombralo antes de repetir.')
    scope = obtener_scope()
    salida = {'fase': args.fase, 'fecha': datetime.now().astimezone().isoformat(),
              'consistencia': 'REQUEST_PLUS', 'consultas': {}}
    for codigo, (sql, params) in CONSULTAS.items():
        filas = list(scope.query('EXPLAIN ' + sql, QueryOptions(
            named_parameters=params, scan_consistency=QueryScanConsistency.REQUEST_PLUS,
            timeout=timedelta(seconds=90))))
        if not filas:
            raise RuntimeError(f'{codigo}: EXPLAIN no devolvio plan')
        ops = list(nodos(filas))
        indices = sorted({n['index'] for n in ops if isinstance(n.get('index'), str)})
        resumen = {'indices': indices,
                   'operadores': [n['#operator'] for n in ops],
                   'fetch': any(n['#operator'] == 'Fetch' for n in ops),
                   'order': any(n['#operator'] == 'Order' for n in ops)}
        salida['consultas'][codigo] = {'sql': sql, 'parametros': params, 'resumen': resumen, 'explain': filas}
        print(f"{codigo}: indices={', '.join(indices) or 'ninguno'} | Fetch={resumen['fetch']} | Order={resumen['order']}")
    destino.parent.mkdir(parents=True, exist_ok=True)
    with destino.open('x', encoding='utf-8') as archivo:
        json.dump(salida, archivo, ensure_ascii=False, indent=2)
    print(f'Planes guardados: {destino}')

if __name__ == '__main__':
    main()
