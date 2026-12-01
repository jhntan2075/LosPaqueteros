package pe.pucp.paqtracker.modulos.ejecucion.dominio;

import java.time.YearMonth;
import java.util.List;

/**
 * Bloqueos subidos para una corrida que la ejecucion lee de la base. Lo implementa el modulo de pedidos.
 */
public interface PuertoBloqueos {

    /**
     * @param lote lote de un archivo de bloqueos subido
     * @return lineas del lote, por mes y posicion; vacio si el lote no existe
     */
    List<BloqueoFuente> delLote(String lote);

    /**
     * @param lote        lote de un archivo de bloqueos subido
     * @param ejecucionId ejecucion que lo usa
     */
    void vincularLote(String lote, String ejecucionId);

    /**
     * Bloqueo tal como lo necesita la ejecucion.
     *
     * @param mes          mes del archivo
     * @param inicioMinuto inicio de la vigencia, en minutos desde la medianoche del primer dia del mes
     * @param finMinuto    fin de la vigencia, en minutos desde la medianoche del primer dia del mes
     * @param puntos       coordenadas de la polilinea (x1,y1,x2,y2[,...])
     */
    record BloqueoFuente(YearMonth mes, int inicioMinuto, int finMinuto, String puntos) {
    }
}
