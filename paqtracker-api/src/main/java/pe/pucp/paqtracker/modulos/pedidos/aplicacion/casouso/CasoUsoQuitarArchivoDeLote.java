package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.archivos.MesArchivo;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioMantenimientoSubido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;

/**
 * Quita de un lote el archivo de un mes (pedidos, bloqueos) o un plan de mantenimiento ya subido, para descartarlo
 * o volver a subirlo sin empezar un lote nuevo. Solo vale mientras ninguna simulacion use el lote. Es idempotente:
 * quitar algo que ya no esta no es un error.
 */
@Service
public class CasoUsoQuitarArchivoDeLote {

    private final RepositorioPedido pedidos;
    private final RepositorioBloqueo bloqueos;
    private final RepositorioMantenimientoSubido mantenimiento;

    /**
     * @param pedidos       persistencia de pedidos
     * @param bloqueos      persistencia de bloqueos
     * @param mantenimiento persistencia de planes de mantenimiento subidos
     */
    public CasoUsoQuitarArchivoDeLote(RepositorioPedido pedidos, RepositorioBloqueo bloqueos,
                                      RepositorioMantenimientoSubido mantenimiento) {
        this.pedidos = pedidos;
        this.bloqueos = bloqueos;
        this.mantenimiento = mantenimiento;
    }

    /**
     * @param lote lote de pedidos
     * @param mes  mes del archivo, YYYYMM
     * @throws OperacionNoPermitidaException si una simulacion ya usa el lote
     */
    public void quitarPedidos(String lote, String mes) {
        if (pedidos.tieneEjecucion(lote)) {
            throw yaEnUso("pedidos");
        }
        pedidos.borrarMes(lote, MesArchivo.interpretar(mes));
    }

    /**
     * @param lote lote de bloqueos
     * @param mes  mes del archivo, YYYYMM
     * @throws OperacionNoPermitidaException si una simulacion ya usa el lote
     */
    public void quitarBloqueos(String lote, String mes) {
        if (bloqueos.tieneEjecucion(lote)) {
            throw yaEnUso("bloqueos");
        }
        bloqueos.borrarMes(lote, MesArchivo.interpretar(mes));
    }

    /**
     * @param lote    lote de mantenimiento
     * @param archivo nombre del archivo, tal como se subio
     * @throws OperacionNoPermitidaException si una simulacion ya usa el lote
     */
    public void quitarMantenimiento(String lote, String archivo) {
        if (mantenimiento.tieneEjecucion(lote)) {
            throw yaEnUso("mantenimiento");
        }
        mantenimiento.borrarArchivo(lote, archivo);
    }

    private static OperacionNoPermitidaException yaEnUso(String tipo) {
        return new OperacionNoPermitidaException("Los archivos de " + tipo + " de este lote ya los usa una "
                + "simulación: no se pueden quitar");
    }
}
