package pe.pucp.paqtracker.modulos.pedidos.dominio;

import java.time.LocalDate;
import java.util.List;

/**
 * Puerto de persistencia de los planes de mantenimiento subidos para una corrida.
 */
public interface RepositorioMantenimientoSubido {

    /**
     * @param intervenciones lineas de un archivo, todas del mismo lote
     */
    void guardarTodos(List<MantenimientoSubido> intervenciones);

    /**
     * @param lote lote de una corrida
     * @return intervenciones del lote por fecha y unidad; vacio si el lote no existe
     */
    List<MantenimientoSubido> listarDelLote(String lote);

    /**
     * @param lote  lote de una corrida
     * @param desde primer dia, inclusive
     * @param hasta ultimo dia, inclusive
     * @return intervenciones del lote en esos dias, por fecha y unidad
     */
    List<MantenimientoSubido> listarDelLoteEntre(String lote, LocalDate desde, LocalDate hasta);

    /**
     * @param lote lote de una corrida
     * @return true si alguna simulacion ya tomo el lote
     */
    boolean tieneEjecucion(String lote);

    /**
     * Quita del lote las intervenciones de un archivo, para volver a subirlo o descartarlo.
     *
     * @param lote    lote de una corrida sin ejecucion
     * @param archivo nombre del archivo, tal como se subio
     * @return intervenciones borradas; 0 si el lote no traia ese archivo
     */
    int borrarArchivo(String lote, String archivo);

    /**
     * @param lote        lote de una corrida sin ejecucion
     * @param ejecucionId ejecucion que lo usa
     * @return intervenciones vinculadas; 0 si el lote no existe o ya tenia ejecucion
     */
    int vincularLote(String lote, String ejecucionId);

    /**
     * @return intervenciones borradas de lotes que ninguna simulacion uso
     */
    int borrarLotesSinEjecucion();
}
