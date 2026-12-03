-- Planes de mantenimiento preventivo subidos para una simulacion (POST /api/archivos/mantenimiento). Igual que
-- los bloqueos, los archivos que se suben para una corrida quedan como un lote que usa solo la simulacion que se
-- crea con el; un lote reune varios archivos mant.preventivo*.txt. Cada fila es una linea aaaammdd:TA01.
-- Sin lote, la simulacion no tiene mantenimientos; el plan del sistema (tabla mantenimiento) es solo del dia a dia.
-- ejecucion_id queda vacio hasta que una simulacion toma el lote; los lotes sin ejecucion se borran al arrancar.

CREATE TABLE mantenimiento_subido (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    lote           VARCHAR(40)  NOT NULL,
    archivo        VARCHAR(200) NOT NULL,
    fecha          DATE         NOT NULL,
    codigo_unidad  VARCHAR(10)  NOT NULL,
    tipo_unidad    VARCHAR(12)  NOT NULL,
    correlativo    INT          NOT NULL,
    ejecucion_id   VARCHAR(40)  NULL,
    cargado_en     DATETIME(6)  NOT NULL,
    CONSTRAINT pk_mantenimiento_subido PRIMARY KEY (id),
    CONSTRAINT uq_mantenimiento_subido_unidad UNIQUE (lote, fecha, codigo_unidad),
    CONSTRAINT ck_mantenimiento_subido_correlativo CHECK (correlativo >= 1)
);

CREATE INDEX idx_mantenimiento_subido_lote ON mantenimiento_subido (lote);
