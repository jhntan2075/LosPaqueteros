package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

/**
 * Estado de la operacion en una planificacion: alimenta los graficos del informe de la corrida (como se
 * comporto la operacion y cuanto tardo el planificador cada vez).
 *
 * @param instanteMs          instante simulado de la planificacion, epoch en milisegundos
 * @param tiempoComputoMs     Ta de esa planificacion
 * @param pedidosEnEspera     pedidos que quedaron en la cola, sin unidad, tras planificar
 * @param unidadesEnRuta      unidades en transito tras planificar
 * @param unidadesDespachadas unidades que salieron con esa planificacion
 */
public record PuntoPlanificacion(long instanteMs, long tiempoComputoMs, int pedidosEnEspera, int unidadesEnRuta,
                                 int unidadesDespachadas) {
}
