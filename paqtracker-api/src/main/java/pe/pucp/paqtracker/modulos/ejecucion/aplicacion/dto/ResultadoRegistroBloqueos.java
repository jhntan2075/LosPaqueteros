package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import java.time.YearMonth;
import java.util.List;

/**
 * Resultado de registrar bloqueos en vivo y replanificar de inmediato.
 *
 * @param ejecucionId       ejecucion en la que quedaron registrados
 * @param mes               mes de la linea de tiempo de la ejecucion; los minutos de los bloqueos cuentan desde su
 *                          primer dia
 * @param bloqueos          bloqueos registrados, en el orden de la solicitud
 * @param replanifico       verdadero si el registro disparo una planificacion
 * @param rutasRecalculadas unidades en ruta que se re-trazaron para rodear los bloqueos
 */
public record ResultadoRegistroBloqueos(String ejecucionId, YearMonth mes, List<SolicitudBloqueoEnVivo> bloqueos,
                                        boolean replanifico, int rutasRecalculadas) {

    /**
     * @param ejecucionId       ejecucion
     * @param mes               mes de la linea de tiempo
     * @param bloqueos          bloqueos registrados
     * @param replanifico       si hubo planificacion
     * @param rutasRecalculadas unidades re-trazadas
     */
    public ResultadoRegistroBloqueos {
        bloqueos = List.copyOf(bloqueos);
    }
}
