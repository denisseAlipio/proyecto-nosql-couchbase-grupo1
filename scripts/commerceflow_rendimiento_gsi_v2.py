"""Benchmark SQL++ de CommerceFlow. Ejecutar desde la raiz del repositorio.
Usa las consultas y parametros del archivo planes_sin_gsi.json, sin modificar datos.
"""
import argparse
import hashlib
import json
import statistics
import sys
from datetime import datetime, timedelta
from pathlib import Path
from time import perf_counter

from couchbase.n1ql import QueryScanConsistency
from couchbase.options import QueryOptions

CODIGOS = tuple(f'Q{i:02}' for i in range(1, 7))
REPETICIONES = 10
ESPERADOS = {'clientes': 100, 'productos': 2, 'pedidos': 100001}


def leer_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def huella(filas):
    # No exigir orden de filas para GROUP BY; conservar duplicados.
    canon = sorted(json.dumps(f, sort_keys=True, ensure_ascii=False) for f in filas)
    return hashlib.sha256(json.dumps(canon, ensure_ascii=False).encode('utf-8')).hexdigest()


def resumen(valores):
    return {k: round(v, 3) for k, v in {
        'media': statistics.mean(valores), 'mediana': statistics.median(valores),
        'minimo': min(valores), 'maximo': max(valores)
    }.items()}


def entero_metrica(valor):
    """Normaliza los contadores del SDK sin omitir la validacion."""
    try:
        numero = int(valor)
    except (TypeError, ValueError):
        contenido = getattr(valor, 'value', valor)
        if callable(contenido):
            contenido = contenido()
        numero = int(contenido)
    if numero < 0:
        raise ValueError(f'Contador negativo: {numero}')
    return numero


def ejecutar(scope, sql, parametros):
    inicio = perf_counter()
    resultado = scope.query(sql, QueryOptions(
        named_parameters=parametros, scan_consistency=QueryScanConsistency.REQUEST_PLUS,
        metrics=True, read_only=True, timeout=timedelta(seconds=90)))
    filas = list(resultado)
    cliente_ms = (perf_counter() - inicio) * 1000
    metricas = resultado.metadata().metrics()
    if metricas is None:
        raise RuntimeError('El servidor no devolvio metricas SQL++.')
    errores = entero_metrica(metricas.error_count())
    cantidad = entero_metrica(metricas.result_count())
    advertencias = entero_metrica(metricas.warning_count())
    if errores != 0 or cantidad != len(filas):
        raise RuntimeError(f'Metricas inconsistentes: errores={errores}, '
                           f'result_count={cantidad}, filas={len(filas)}.')
    return {'cliente_ms': cliente_ms,
            'servidor_elapsed_ms': metricas.elapsed_time().total_seconds() * 1000,
            'servidor_execution_ms': metricas.execution_time().total_seconds() * 1000,
            'filas': len(filas), 'sha256': huella(filas),
            'advertencias': advertencias}


def verificar_conteos(scope):
    conteos = {}
    for coleccion, campo in [('clientes','cliente_id'), ('productos','producto_id'), ('pedidos','pedido_id')]:
        filtro = 'p.tipo = "pedido"' if coleccion == 'pedidos' else f'p.{campo} IS NOT MISSING'
        sql = f'SELECT COUNT(p.{campo}) AS total FROM `{coleccion}` AS p WHERE {filtro}'
        filas = list(scope.query(sql, QueryOptions(read_only=True,
            scan_consistency=QueryScanConsistency.REQUEST_PLUS, timeout=timedelta(seconds=90))))
        conteos[coleccion] = filas[0]['total']
    if conteos != ESPERADOS:
        raise RuntimeError(f'Conteos diferentes a la linea base: {conteos}')
    return conteos


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--fase', required=True, choices=['sin_gsi','con_gsi'])
    args = parser.parse_args()
    raiz = Path.cwd()
    if not (raiz / 'backend' / 'db.py').is_file():
        raise SystemExit('Ejecuta desde la raiz del repositorio CommerceFlow.')
    sys.path.insert(0, str(raiz / 'backend'))
    from db import obtener_scope
    carpeta = raiz.parent / 'Respaldos-CommerceFlow'
    base = leer_json(carpeta / 'planes_sin_gsi.json')
    if base['fase'] != 'sin_gsi' or base['consistencia'] != 'REQUEST_PLUS':
        raise RuntimeError('El archivo de planes no corresponde a la linea base.')
    destino = carpeta / f'rendimiento_{args.fase}.json'
    if destino.exists():
        raise SystemExit(f'Ya existe {destino}. Conservalo y renombralo antes de repetir.')
    referencia = None
    if args.fase == 'con_gsi':
        referencia = leer_json(carpeta / 'rendimiento_sin_gsi.json')
        planes = leer_json(carpeta / 'planes_con_gsi.json')
        for codigo in CODIGOS:
            for clave in ('sql','parametros'):
                if base['consultas'][codigo][clave] != planes['consultas'][codigo][clave]:
                    raise RuntimeError(f'{codigo}: las consultas antes y despues son diferentes.')
                if base['consultas'][codigo][clave] != referencia['consultas'][codigo][clave]:
                    raise RuntimeError(f'{codigo}: la medicion de referencia no corresponde.')
    scope = obtener_scope()
    indices = list(scope.query('SELECT name, state FROM system:indexes WHERE bucket_id = "ecommerce_db" AND scope_id = "gestion_pedidos"',
        QueryOptions(read_only=True, timeout=timedelta(seconds=90))))
    if args.fase == 'sin_gsi' and indices:
        raise RuntimeError(f'Hay indices en la fase sin_gsi: {indices}')
    if args.fase == 'con_gsi' and (not indices or any(i['state'] != 'online' for i in indices)):
        raise RuntimeError(f'Los indices no estan listos: {indices}')
    conteos = verificar_conteos(scope)
    salida = {'fase': args.fase, 'fecha_inicio': datetime.now().astimezone().isoformat(),
              'consistencia': 'REQUEST_PLUS', 'repeticiones': REPETICIONES,
              'calentamientos_por_consulta': 1, 'indices': indices, 'conteos_iniciales': conteos,
              'consultas': {}}
    print(f'Fase: {args.fase} | Conteos: {conteos} | Indices: {len(indices)}', flush=True)
    for codigo in CODIGOS:
        q = base['consultas'][codigo]
        sql, params = q['sql'], q['parametros']
        if not sql.lstrip().upper().startswith('SELECT '):
            raise RuntimeError(f'{codigo}: se esperaba SELECT.')
        calentamiento = ejecutar(scope, sql, params)
        muestras = []
        for _ in range(REPETICIONES):
            muestra = ejecutar(scope, sql, params)
            if muestra['sha256'] != calentamiento['sha256']:
                raise RuntimeError(f'{codigo}: resultados cambiaron durante la medicion.')
            muestras.append(muestra)
        if referencia and referencia['consultas'][codigo]['sha256'] != calentamiento['sha256']:
            raise RuntimeError(f'{codigo}: los resultados difieren de la linea base.')
        estadisticas = {k: resumen([m[k] for m in muestras]) for k in
                        ('cliente_ms','servidor_elapsed_ms','servidor_execution_ms')}
        salida['consultas'][codigo] = {'sql': sql, 'parametros': params,
            'filas': calentamiento['filas'], 'sha256': calentamiento['sha256'],
            'calentamiento': calentamiento, 'muestras': muestras, 'estadisticas': estadisticas}
        s = estadisticas['servidor_execution_ms']
        print(f"{codigo}: filas={calentamiento['filas']} | media={s['media']:.3f} ms | mediana={s['mediana']:.3f} ms | min={s['minimo']:.3f} ms | max={s['maximo']:.3f} ms | SDK mediana={estadisticas['cliente_ms']['mediana']:.3f} ms", flush=True)
    salida['conteos_finales'] = verificar_conteos(scope)
    salida['fecha_fin'] = datetime.now().astimezone().isoformat()
    with destino.open('x', encoding='utf-8') as f:
        json.dump(salida, f, ensure_ascii=False, indent=2)
    print(f'Mediciones completas: {len(CODIGOS)*REPETICIONES}/{len(CODIGOS)*REPETICIONES}')
    print(f'Resultados guardados: {destino}')


if __name__ == '__main__':
    main()
