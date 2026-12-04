package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.IndicadoresOperacion;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Resumen de una ejecucion para listarla y controlarla.
 *
 * @param id            identificador; el topico STOMP es /topic/ejecuciones/{id}/estado
 * @param nombre        nombre visible
 * @param tipoEscenario DIA_A_DIA, SIMULACION_PERIODO o COLAPSO_LOGISTICO
 * @param estado        estado actual
 * @param algoritmo     GA o IACO
 * @param fechaInicio   primer dia del horizonte
 * @param horaInicio    hora del primer dia en la que arranca el reloj
 * @param dias          dias del horizonte
 * @param relojSimulado reloj simulado legible
 * @param relojReal     reloj real legible
 * @param parametros    parametros con los que corre
 * @param indicadores   KPI de la ultima instantanea, o null si aun no corre
 * @param flota         composicion de la flota
 * @param historica     verdadero si ya no esta en memoria (corrida pasada o de antes de un reinicio): solo hay
 *                      su resultado guardado, sin mapa ni instantaneas
 * @param resultado     resultado guardado; solo en las historicas
 * @param rangosSemaforo rangos del semaforo con los que corre o corrio la simulacion; null si no se guardaron
 *                       (el dia a dia sigue los globales)
 */
public record RespuestaEjecucion(String id, String nombre, String tipoEscenario, String estado, String algoritmo,
                                 LocalDate fechaInicio, LocalTime horaInicio, int dias, String relojSimulado, String relojReal,
                                 ParametrosEjecucion parametros, IndicadoresOperacion indicadores,
                                 ComposicionFlota flota, boolean historica, ResultadoGuardado resultado,
                                 RangosSemaforoApi rangosSemaforo) {
}
