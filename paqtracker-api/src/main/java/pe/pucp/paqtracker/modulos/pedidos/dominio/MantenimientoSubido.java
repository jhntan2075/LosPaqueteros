package pe.pucp.paqtracker.modulos.pedidos.dominio;

import pe.pucp.paqtracker.modelo.TipoVehiculo;
import java.time.LocalDate;

/**
 * Intervencion de un plan de mantenimiento preventivo subido para una simulacion.
 *
 * @param lote         lote de la corrida
 * @param archivo      nombre del archivo del que salio
 * @param fecha        dia que la unidad pasa en el taller
 * @param codigoUnidad codigo de la unidad en el archivo (TA01, TM07, TB11)
 * @param tipo         tipo de la unidad
 * @param correlativo  numero de la unidad dentro de su tipo, desde 1
 */
public record MantenimientoSubido(String lote, String archivo, LocalDate fecha, String codigoUnidad,
                                  TipoVehiculo tipo, int correlativo) {

    /**
     * @return clave que identifica la intervencion dentro del lote: fecha y unidad
     */
    public String clave() {
        return fecha + ":" + codigoUnidad;
    }
}
