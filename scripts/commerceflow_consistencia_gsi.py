"""Prueba controlada de lectura tras escritura en un indice GSI de CommerceFlow.
Ejecutar desde la raiz del repositorio. No modifica archivos del backend.
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from couchbase.n1ql import QueryScanConsistency
from couchbase.options import QueryOptions, InsertOptions, ReplaceOptions
from couchbase.exceptions import DocumentNotFoundException

REPETICIONES = 10
INDICE = 'idx_pedidos_cliente_fecha'
SQL = '''SELECT p.pedido_id, p.estado_actual, p.total
FROM `pedidos` AS p USE INDEX (`idx_pedidos_cliente_fecha` USING GSI)
WHERE p.cliente_id = $cliente AND p.pedido_id = $pedido'''
MODOS = (QueryScanConsistency.NOT_BOUNDED, QueryScanConsistency.REQUEST_PLUS)


def consultar(scope, sql, params, modo=QueryScanConsistency.REQUEST_PLUS):
    return list(scope.query(sql, QueryOptions(
        named_parameters=params, scan_consistency=modo,
        read_only=True, timeout=timedelta(seconds=90))))


def indices_en(obj):
    if isinstance(obj, dict):
        if isinstance(obj.get('index'), str):
            yield obj['index']
        for v in obj.values():
            yield from indices_en(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from indices_en(v)


def comparar(scope, params, esperado, etapa, ronda):
    pruebas = {}
    # NOT_BOUNDED primero para no sincronizar antes de observarlo.
    for modo in MODOS:
        filas = consultar(scope, SQL, params, modo)
        pruebas[modo.name] = {'correcto': filas == esperado, 'filas': filas}
    registro = {'ronda': ronda, 'operacion': etapa, 'esperado': esperado,
                'modos': pruebas}
    print(f'{ronda:02d} {etapa:6} | NOT_BOUNDED={pruebas["NOT_BOUNDED"]["correcto"]} '
          f'| REQUEST_PLUS={pruebas["REQUEST_PLUS"]["correcto"]}', flush=True)
    return registro


def main():
    raiz = Path.cwd()
    if not (raiz / 'backend' / 'db.py').is_file():
        raise SystemExit('Ejecuta desde la raiz del repositorio.')
    sys.path.insert(0, str(raiz / 'backend'))
    from db import obtener_scope, obtener_coleccion
    scope = obtener_scope()
    pedidos = obtener_coleccion('pedidos')
    destino = raiz.parent / 'Respaldos-CommerceFlow' / 'consistencia_con_gsi.json'
    if destino.exists():
        raise SystemExit(f'Ya existe {destino}. Renombralo antes de repetir.')
    destino.parent.mkdir(parents=True, exist_ok=True)
    indices = consultar(scope, 'SELECT name, state FROM system:indexes WHERE bucket_id = "ecommerce_db" AND scope_id = "gestion_pedidos" AND keyspace_id = "pedidos"', {})
    if not any(i['name'] == INDICE and i['state'] == 'online' for i in indices):
        raise RuntimeError(f'Indice no disponible: {INDICE}')
    count_sql = 'SELECT COUNT(p.pedido_id) AS total FROM `pedidos` AS p WHERE p.tipo = "pedido"'
    inicial = consultar(scope, count_sql, {})[0]['total']
    if inicial != 100001:
        raise RuntimeError(f'Conteo de pedidos inesperado: {inicial}')
    token = uuid4().hex.upper()
    cliente = f'CLI-PRUEBA-GSI-{token}'
    plan = consultar(scope, 'EXPLAIN ' + SQL, {'cliente': cliente, 'pedido': f'ORD-PRUEBA-GSI-{token}-01'})
    utilizados = sorted(set(indices_en(plan)))
    if INDICE not in utilizados or '#sequentialscan' in utilizados:
        raise RuntimeError(f'No se confirma el uso del indice: {utilizados}')
    print(f'Indice verificado: {utilizados} | Pedidos iniciales: {inicial}', flush=True)
    registros = []
    claves = []
    for ronda in range(1, REPETICIONES + 1):
        pedido = f'ORD-PRUEBA-GSI-{token}-{ronda:02d}'
        clave = 'pedido::' + pedido
        claves.append(clave)
        params = {'cliente': cliente, 'pedido': pedido}
        doc = {'tipo': 'prueba_consistencia', 'pedido_id': pedido,
               'cliente_id': cliente, 'estado_actual': 'pendiente',
               'fecha_creacion': datetime.now(timezone.utc).isoformat(timespec='seconds'),
               'total': 10, 'moneda': 'PEN'}
        creado = False
        try:
            # La caducidad limita residuos si se interrumpe el proceso.
            pedidos.insert(clave, doc, InsertOptions(expiry=timedelta(hours=1)))
            creado = True
            registros.append(comparar(scope, params, [{'pedido_id': pedido, 'estado_actual': 'pendiente', 'total': 10}], 'CREATE', ronda))
            doc['estado_actual'] = 'pagado'
            doc['total'] = 15
            pedidos.replace(clave, doc, ReplaceOptions(expiry=timedelta(hours=1)))
            registros.append(comparar(scope, params, [{'pedido_id': pedido, 'estado_actual': 'pagado', 'total': 15}], 'UPDATE', ronda))
            pedidos.remove(clave)
            creado = False
            registros.append(comparar(scope, params, [], 'DELETE', ronda))
        finally:
            if creado:
                try:
                    pedidos.remove(clave)
                except DocumentNotFoundException:
                    pass
    restantes = [k for k in claves if pedidos.exists(k).exists]
    final = consultar(scope, count_sql, {})[0]['total']
    resumen = {}
    for modo in MODOS:
        correctas = sum(r['modos'][modo.name]['correcto'] for r in registros)
        resumen[modo.name] = {'correctas': correctas, 'total': len(registros), 'desactualizadas': len(registros)-correctas}
        print(f'{modo.name}: {correctas}/{len(registros)} lecturas correctas | discrepancias={len(registros)-correctas}')
    print(f'Documentos temporales restantes: {len(restantes)}')
    print(f'Pedidos iniciales/finales: {inicial}/{final}')
    salida = {'fecha': datetime.now(timezone.utc).isoformat(), 'indice': INDICE,
              'sql': SQL, 'plan': plan, 'repeticiones': REPETICIONES,
              'orden_lectura': [m.name for m in MODOS], 'registros': registros,
              'resumen': resumen, 'pedidos_iniciales': inicial,
              'pedidos_finales': final, 'temporales_restantes': restantes}
    with destino.open('x', encoding='utf-8') as f:
        json.dump(salida, f, ensure_ascii=False, indent=2)
    print(f'Resultados guardados: {destino}')
    if restantes or final != inicial or resumen['REQUEST_PLUS']['desactualizadas']:
        raise SystemExit('Se detectaron discrepancias que deben investigarse.')


if __name__ == '__main__':
    main()
