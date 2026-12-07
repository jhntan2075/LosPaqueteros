package pe.pucp.paqtracker.modulos.incidencias.aplicacion.dto;

/**
 * Averia registrada. Si era para ahora ya esta aplicada; si no, el motor la aplica en el salto Sc que alcance
 * su instante y lo difunde con el evento {@code UNIDAD_AVERIADA}.
 *
 * @param id                identificador del registro
 * @param ejecucionId       ejecucion en que se registro
 * @param unidad            codigo visible de la unidad
 * @param tipo              severidad: 1, 2 o 3
 * @param estado            APLICADA: la unidad ya figura averiada; PROGRAMADA: encolada, a la espera de su
 *                          instante (se puede deshacer)
 * @param instanteMs        instante simulado de la averia, epoch en milisegundos
 * @param reincorporacionMs instante simulado estimado en que la unidad vuelve a operar
 * @param trasladoCentralMs instante simulado del traslado al almacen central, o null en tipo 1
 */
public record RespuestaRegistroAveria(Long id, String ejecucionId, String unidad, int tipo, String estado,
                                      long instanteMs, long reincorporacionMs, Long trasladoCentralMs) {
}
