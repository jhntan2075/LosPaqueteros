package pe.pucp.paqtracker.modulos.pedidos.aplicacion.servicio;

import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Set;

/**
 * Reglas para agregar el archivo de otro mes a un lote de corrida ya subido, de modo que una simulacion reciba
 * varios meses de pedidos o de bloqueos en un solo lote. Comun a los pedidos y a los bloqueos.
 */
public final class AmpliacionLote {

    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");

    /**
     * @param tipo           "pedidos" o "bloqueos", para el mensaje
     * @param lote           lote al que se agrega el archivo
     * @param mes            mes del archivo
     * @param mesesDelLote   meses que el lote ya tiene
     * @param tieneEjecucion true si alguna simulacion ya tomo el lote
     * @throws RecursoNoEncontradoException  si el lote no existe (o se borro al reiniciar la API)
     * @throws OperacionNoPermitidaException si una simulacion ya usa el lote o el lote ya trae ese mes
     */
    public static void validar(String tipo, String lote, YearMonth mes, Set<YearMonth> mesesDelLote,
                               boolean tieneEjecucion) {
        if (mesesDelLote.isEmpty()) {
            throw new RecursoNoEncontradoException("el lote de " + tipo, lote);
        }
        if (tieneEjecucion) {
            throw new OperacionNoPermitidaException("Los archivos de " + tipo + " de este lote ya los usa una "
                    + "simulación; vuelva a subirlos para la nueva");
        }
        if (mesesDelLote.contains(mes)) {
            throw new OperacionNoPermitidaException("Ya se subió un archivo de " + tipo + " del mes "
                    + mes.format(FORMATO_MES) + " para esta simulación");
        }
    }

    /**
     * Igual que {@link #validar(String, String, YearMonth, Set, boolean)}, con las respuestas ya calculadas: sirve
     * cuando contar los meses del lote saldria caro (un lote de pedidos puede tener un millon de filas).
     *
     * @param tipo           "pedidos" o "bloqueos", para el mensaje
     * @param lote           lote al que se agrega el archivo
     * @param mes            mes del archivo
     * @param existeLote     true si el lote existe
     * @param mesRepetido    true si el lote ya trae ese mes
     * @param tieneEjecucion true si alguna simulacion ya tomo el lote
     */
    public static void validar(String tipo, String lote, YearMonth mes, boolean existeLote, boolean mesRepetido,
                               boolean tieneEjecucion) {
        if (!existeLote) {
            throw new RecursoNoEncontradoException("el lote de " + tipo, lote);
        }
        if (tieneEjecucion) {
            throw new OperacionNoPermitidaException("Los archivos de " + tipo + " de este lote ya los usa una "
                    + "simulación; vuelva a subirlos para la nueva");
        }
        if (mesRepetido) {
            throw new OperacionNoPermitidaException("Ya se subió un archivo de " + tipo + " del mes "
                    + mes.format(FORMATO_MES) + " para esta simulación");
        }
    }

    private AmpliacionLote() {
    }
}
