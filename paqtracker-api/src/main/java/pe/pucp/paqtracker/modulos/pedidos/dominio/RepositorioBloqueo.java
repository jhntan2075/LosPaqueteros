package pe.pucp.paqtracker.modulos.pedidos.dominio;

import java.time.YearMonth;
import java.util.List;
import java.util.Set;

/**
 * Puerto de persistencia de los bloqueos subidos para una corrida.
 */
public interface RepositorioBloqueo {

    /**
     * @param bloqueos lineas de un archivo, todas del mismo lote
     */
    void guardarTodos(List<BloqueoRegistrado> bloqueos);

    /**
     * @param lote lote de una corrida
     * @return bloqueos del lote, por mes y posicion en el archivo; vacio si el lote no existe
     */
    List<BloqueoRegistrado> listarDelLote(String lote);

    /**
     * @param lote lote de una corrida
     * @return meses que trae el lote; vacio si no existe
     */
    Set<YearMonth> mesesDelLote(String lote);

    /**
     * @param lote lote de una corrida
     * @return true si alguna simulacion ya tomo el lote
     */
    boolean tieneEjecucion(String lote);

    /**
     * Quita del lote el archivo de un mes, para volver a subirlo o descartarlo.
     *
     * @param lote lote de una corrida sin ejecucion
     * @param mes  mes del archivo
     * @return bloqueos borrados; 0 si el lote no traia ese mes
     */
    int borrarMes(String lote, YearMonth mes);

    /**
     * @param lote        lote de una corrida sin ejecucion
     * @param ejecucionId ejecucion que lo usa
     * @return bloqueos vinculados; 0 si el lote no existe o ya tenia ejecucion
     */
    int vincularLote(String lote, String ejecucionId);

    /**
     * @return bloqueos borrados de lotes que ninguna simulacion uso
     */
    int borrarLotesSinEjecucion();
}
