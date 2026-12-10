-- B1-B3: metricas de cumplimiento por pedido, estado al cierre y top 10 de pedidos tardios
-- para que las corridas guardadas tengan la misma informacion que las corridas en vivo.

ALTER TABLE ejecucion ADD COLUMN pedidos_entregados INT NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN pedidos_a_tiempo INT NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN pedidos_en_ruta INT NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN pedidos_en_espera INT NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN tiempo_promedio_entrega_min DOUBLE NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN unidades_averiadas INT NOT NULL DEFAULT 0;
ALTER TABLE ejecucion ADD COLUMN almacenes_cierre VARCHAR(2000) NULL;
ALTER TABLE ejecucion ADD COLUMN pedidos_tardios VARCHAR(4000) NULL;
