-- CommerceFlow | Grupo 1 | Couchbase Community 7.6.1
-- Paso 42: indices GSI de la coleccion pedidos.
-- Ejecutar cada CREATE INDEX por separado en Query Workbench
-- solo en un entorno donde el indice correspondiente aun no exista.
-- Los cuatro indices ya fueron creados en el entorno de evaluacion.

-- Q01 y Q04: listado general y rango de fechas.
CREATE INDEX idx_pedidos_fecha
ON `ecommerce_db`.`gestion_pedidos`.`pedidos` (
    STR_TO_MILLIS(fecha_creacion) DESC INCLUDE MISSING,
    pedido_id DESC,
    cliente_id,
    estado_actual,
    fecha_creacion,
    total,
    moneda
)
USING GSI;

-- Q02: filtro por cliente y orden cronologico.
CREATE INDEX idx_pedidos_cliente_fecha
ON `ecommerce_db`.`gestion_pedidos`.`pedidos` (
    cliente_id,
    STR_TO_MILLIS(fecha_creacion) DESC,
    pedido_id DESC,
    estado_actual,
    fecha_creacion,
    total,
    moneda
)
USING GSI;

-- Q03: filtro por estado y orden cronologico.
CREATE INDEX idx_pedidos_estado_fecha
ON `ecommerce_db`.`gestion_pedidos`.`pedidos` (
    estado_actual INCLUDE MISSING,
    STR_TO_MILLIS(fecha_creacion) DESC,
    pedido_id DESC,
    cliente_id,
    fecha_creacion,
    total,
    moneda
)
USING GSI;

-- Q05: filtro combinado por cliente, estado y fecha.
CREATE INDEX idx_pedidos_cliente_estado_fecha
ON `ecommerce_db`.`gestion_pedidos`.`pedidos` (
    cliente_id,
    estado_actual,
    STR_TO_MILLIS(fecha_creacion) DESC,
    pedido_id DESC,
    fecha_creacion,
    total,
    moneda
)
USING GSI;

-- Verificacion de los indices de pedidos (solo lectura).
SELECT name, keyspace_id, index_key, is_primary, state
FROM system:indexes
WHERE bucket_id = "ecommerce_db"
AND scope_id = "gestion_pedidos"
AND keyspace_id = "pedidos"
ORDER BY name;
