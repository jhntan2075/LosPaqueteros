-- Vinculo lote de pedidos -> ejecucion en una tabla propia, con una fila por lote.
-- Antes, crear una simulacion hacia UPDATE pedido SET ejecucion_id = ... sobre todo el lote: con todos los archivos
-- subidos (2026-2030) eran ~500 000 filas en una sola transaccion y la peticion pasaba los 120 s del proxy (504).
-- Ahora se inserta una sola fila; pedido.ejecucion_id deja de escribirse para los lotes de corrida.
-- El primer lote vinculado se queda con su ejecucion (la clave es el lote), igual que antes.

CREATE TABLE lote_pedidos_ejecucion (
    lote          VARCHAR(40) NOT NULL,
    ejecucion_id  VARCHAR(40) NOT NULL,
    vinculado_en  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT pk_lote_pedidos_ejecucion PRIMARY KEY (lote)
);

INSERT INTO lote_pedidos_ejecucion (lote, ejecucion_id)
SELECT lote, MIN(ejecucion_id)
FROM pedido
WHERE origen = 'ARCHIVO_CORRIDA' AND lote IS NOT NULL AND ejecucion_id IS NOT NULL
GROUP BY lote;
