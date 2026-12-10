package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.CodigosFlota;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.NomenclaturaOperacion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.AlmacenCierre;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ColapsoRegistrado;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ResultadoEjecucion;
import pe.pucp.paqtracker.simulacion.ColapsoLogistico;
import pe.pucp.paqtracker.simulacion.ResultadoSimulacion;
import pe.pucp.paqtracker.simulacion.SimulacionEnCurso;
import java.util.List;
import java.util.Map;

/**
 * Traduce el resultado que acumula el nucleo a las metricas que se guardan de cada ejecucion.
 */
final class MetricasEjecucion {

    private MetricasEjecucion() {
    }

    /**
     * @param resultado resultado acumulado por la simulacion
     * @return metricas para guardar
     */
    static ResultadoEjecucion de(ResultadoSimulacion resultado) {
        return de(resultado, null, 0);
    }

    /**
     * @param simulacion  simulacion en curso
     * @param seguimiento seguimiento de pedidos para cumplimiento y estado al cierre
     * @return metricas completas para guardar o informar
     */
    static ResultadoEjecucion de(SimulacionEnCurso simulacion, SeguimientoPedidos seguimiento) {
        int averiadas = 0;
        for (Vehiculo vehiculo : simulacion.getFlota()) {
            if (vehiculo.getEstado() == EstadoVehiculo.AVERIADA) {
                averiadas++;
            }
        }
        return de(simulacion.getResultado(), seguimiento, averiadas);
    }

    private static ResultadoEjecucion de(ResultadoSimulacion resultado, SeguimientoPedidos seguimiento,
                                         int unidadesAveriadas) {
        Map<String, Integer> uso = resultado.getUsoPorTipo();
        SeguimientoPedidos.ResumenPedidos resumen = seguimiento == null
                ? new SeguimientoPedidos.ResumenPedidos(0, 0, 0, 0, 0.0, "")
                : seguimiento.resumenPedidos();
        return new ResultadoEjecucion(resultado.getTotalEntregas(), resultado.getTotalIncumplimientos(),
                resultado.getEntregasTarde(), resultado.getDistanciaTotal(), resultado.getCostoTotal(),
                resultado.getProductosEntregados(), resultado.getProductosFueraDePlazo(),
                resultado.getRetrasoTotalMinutos(), resultado.getRetrasoPonderadoPorProductos(),
                resultado.getReplanificaciones(), resultado.getTiempoComputoMaximoMs(),
                resultado.getTiempoComputoTotalMs(), resultado.getEjecucionesMedidas(),
                resultado.getPicoUnidadesEnUso(), uso.getOrDefault(TipoVehiculo.AUTO.name(), 0),
                uso.getOrDefault(TipoVehiculo.MOTOCICLETA.name(), 0),
                uso.getOrDefault(TipoVehiculo.BICICLETA.name(), 0), resultado.getAveriasAtendidas(),
                resumen.entregados(), resumen.aTiempo(), resumen.enRuta(), resumen.enEspera(),
                resumen.tiempoPromedioMin(), unidadesAveriadas);
    }

    /**
     * @param simulacion simulacion en curso
     * @param rangos     rangos del semaforo vigentes para inventario
     * @return estado de cada almacen al cierre
     */
    static List<AlmacenCierre> almacenes(SimulacionEnCurso simulacion, RangosSemaforo rangos) {
        return simulacion.getAlmacenes().stream().map(almacen -> aAlmacenCierre(almacen, rangos)).toList();
    }

    private static AlmacenCierre aAlmacenCierre(Almacen almacen, RangosSemaforo rangos) {
        String codigo = NomenclaturaOperacion.codigoAlmacen(almacen);
        String nombre = NomenclaturaOperacion.nombreAlmacen(almacen);
        if (almacen.esIlimitado()) {
            return new AlmacenCierre(codigo, nombre, null, null, true, null);
        }
        double fraccion = (double) almacen.getStockDisponible() / almacen.getCapacidadMaxima();
        return new AlmacenCierre(codigo, nombre, almacen.getStockDisponible(), almacen.getCapacidadMaxima(),
                false, rangos.inventario().nivel(fraccion));
    }

    /**
     * @param resultado    resultado acumulado por la simulacion
     * @param lineaTiempo  relacion entre minutos simulados y fechas
     * @param codigosFlota codigos visibles de las unidades
     * @return instante y causa del colapso, o null si no hubo
     */
    static ColapsoRegistrado colapso(ResultadoSimulacion resultado, LineaTiempo lineaTiempo,
                                     CodigosFlota codigosFlota) {
        return resultado.getColapso().map(colapso -> new ColapsoRegistrado(
                lineaTiempo.aFecha(colapso.getInstante()).toInstant(), colapso.getCausa().name(),
                NomenclaturaOperacion.codigoPedido(colapso.getIdPedido()),
                colapso.getVehiculo().map(codigosFlota::codigo).orElse(null),
                lineaTiempo.aFecha(colapso.getHoraLimite()).toInstant(),
                colapso.getCausa() == ColapsoLogistico.Causa.ENTREGA_TARDIA
                        ? lineaTiempo.aFecha(colapso.getLlegadaEstimada()).toInstant() : null))
                .orElse(null);
    }
}
