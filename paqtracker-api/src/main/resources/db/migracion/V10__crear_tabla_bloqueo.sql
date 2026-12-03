-- Bloqueos subidos para una simulacion (POST /api/archivos/bloqueos). Igual que los pedidos de archivo, cada
-- archivo queda como un lote que usa solo la corrida que se crea con el; la solucion no trae bloqueos
-- precargados. Cada fila es una linea del archivo bloqueo.AAMM.txt:
--   inicio_minuto / fin_minuto: vigencia en minutos desde la medianoche del primer dia de mes_archivo.
--   puntos: coordenadas de la polilinea tal como vienen en el archivo (x1,y1,x2,y2[,...]).
-- ejecucion_id queda vacio hasta que una simulacion toma el lote; los lotes sin ejecucion se borran al arrancar.

CREATE TABLE bloqueo (
    id             BIGINT        NOT NULL AUTO_INCREMENT,
    lote           VARCHAR(40)   NOT NULL,
    mes_archivo    VARCHAR(6)    NOT NULL,
    orden          INT           NOT NULL,
    inicio_minuto  INT           NOT NULL,
    fin_minuto     INT           NOT NULL,
    puntos         VARCHAR(2000) NOT NULL,
    ejecucion_id   VARCHAR(40)   NULL,
    cargado_en     DATETIME(6)   NOT NULL,
    CONSTRAINT pk_bloqueo PRIMARY KEY (id),
    CONSTRAINT uq_bloqueo_archivo UNIQUE (lote, mes_archivo, orden)
);

CREATE INDEX idx_bloqueo_lote ON bloqueo (lote);
