package pe.pucp.paqtracker.modulos.ejecucion.dominio;

import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimiento.MantenimientoFuente;
import java.time.LocalDate;
import java.util.List;

/**
 * Planes de mantenimiento preventivo subidos para una corrida que la ejecucion lee de la base. Lo implementa el
 * modulo de pedidos, que recibe los archivos de entrada de las simulaciones.
 */
public interface PuertoMantenimientoSubido {

    /**
     * @param lote  lote de los archivos de mantenimiento subidos
     * @param desde primer dia, inclusive
     * @param hasta ultimo dia, inclusive
     * @return intervenciones del lote en esos dias; vacio si el lote no existe
     */
    List<MantenimientoFuente> entre(String lote, LocalDate desde, LocalDate hasta);

    /**
     * @param lote        lote de los archivos de mantenimiento subidos
     * @param ejecucionId ejecucion que lo usa
     */
    void vincularLote(String lote, String ejecucionId);
}
