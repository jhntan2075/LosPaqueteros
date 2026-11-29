package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import java.util.List;

/**
 * Velocidades que se pueden elegir para una simulacion (de periodo o hasta el colapso), antes de iniciarla o
 * mientras corre. El factor k son los minutos simulados por minuto real: x180 = 3 h por minuto, x1440 = 1 dia
 * por minuto. Son opciones fijas para no pedir una velocidad que el planificador no alcanza.
 *
 * @param factorAceleracion velocidad k pedida
 */
public record VelocidadSimulacion(Double factorAceleracion) {

    /** Velocidades permitidas, de menor a mayor. */
    public static final List<Double> PERMITIDAS = List.of(180.0, 600.0, 1440.0, 3600.0);

    /**
     * @param factor velocidad pedida
     * @return la misma velocidad, si esta permitida
     * @throws SolicitudInvalidaException si no es una de las permitidas
     */
    public static double validar(Double factor) {
        if (factor == null || !PERMITIDAS.contains(factor)) {
            throw new SolicitudInvalidaException("Velocidad no permitida: " + factor + ". Elija una de "
                    + PERMITIDAS.stream().map(k -> "x" + k.intValue()).toList());
        }
        return factor;
    }
}
