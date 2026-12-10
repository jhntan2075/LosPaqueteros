package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.configuracion.PropiedadesDominio;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.mapeador.MapeadorEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.CargadorDatosEscenario;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.CreadorEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.GeneradorIdSimulacion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.MotorEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoBloqueos;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimientoSubido;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.planificacion.dominio.AlgoritmoPlanificacion;

/**
 * Implementa CU-16 Ejecutar la simulacion de un periodo: crea la ejecucion sobre los dias pedidos con
 * reloj acelerado. Queda CONFIGURADA; el reloj arranca con la accion iniciar.
 */
@Service
public class CasoUsoEjecutarSimulacionPeriodo {

    private static final int DIAS_POR_DEFECTO = 5;

    private final CargadorDatosEscenario cargadorDatos;
    private final CreadorEjecucion creador;
    private final GeneradorIdSimulacion generadorId;
    private final MapeadorEjecucion mapeador;
    private final PropiedadesDominio propiedades;
    private final PuertoPedidos pedidos;
    private final PuertoBloqueos bloqueos;
    private final PuertoMantenimientoSubido mantenimiento;

    /**
     * @param cargadorDatos lector de los datos del periodo
     * @param creador       alta comun de ejecuciones
     * @param generadorId   correlativo secuencial para el identificador visible
     * @param mapeador      conversion a DTO
     * @param propiedades   parametros de la operacion
     * @param pedidos       pedidos guardados, donde el lote subido queda atado a la corrida
     * @param bloqueos      bloqueos guardados, donde el lote subido queda atado a la corrida
     * @param mantenimiento planes de mantenimiento subidos, donde el lote queda atado a la corrida
     */
    public CasoUsoEjecutarSimulacionPeriodo(CargadorDatosEscenario cargadorDatos, CreadorEjecucion creador,
                                            GeneradorIdSimulacion generadorId, MapeadorEjecucion mapeador,
                                            PropiedadesDominio propiedades, PuertoPedidos pedidos,
                                            PuertoBloqueos bloqueos, PuertoMantenimientoSubido mantenimiento) {
        this.cargadorDatos = cargadorDatos;
        this.creador = creador;
        this.generadorId = generadorId;
        this.mapeador = mapeador;
        this.propiedades = propiedades;
        this.pedidos = pedidos;
        this.bloqueos = bloqueos;
        this.mantenimiento = mantenimiento;
    }

    /**
     * @param solicitud fecha de inicio, dias y algoritmo
     * @return ejecucion creada, en estado CONFIGURADA
     * @throws SolicitudInvalidaException si los dias exceden el maximo o no hay datos en el periodo
     */
    public RespuestaEjecucion ejecutar(SolicitudCreacionEjecucion solicitud) {
        int dias = solicitud.dias() == null ? DIAS_POR_DEFECTO : solicitud.dias();
        int maximo = propiedades.ejecucion().diasPeriodoMax();
        if (dias > maximo) {
            throw new SolicitudInvalidaException("El periodo admite hasta " + maximo + " días: " + dias);
        }
        RangosSemaforo rangos = solicitud.rangosPropios();
        cargadorDatos.exigirVentasDelRango(solicitud.fechaInicio(), solicitud.horaInicioOMedianoche(), dias,
                solicitud.lotePedidos());
        AlgoritmoPlanificacion algoritmo = AlgoritmoPlanificacion.desde(solicitud.algoritmo() == null
                ? propiedades.planificador().algoritmo() : solicitud.algoritmo());
        String id = generadorId.siguiente(TipoEscenario.SIMULACION_PERIODO);
        String nombre = solicitud.nombreOPorDefecto(id);
        MotorEjecucion motor = creador.crear(id, nombre,
                TipoEscenario.SIMULACION_PERIODO, algoritmo, solicitud.fechaInicio(),
                solicitud.horaInicioOMedianoche(), dias,
                solicitud.factorOPorDefecto(propiedades.ejecucion().factorPeriodo()), cargadorDatos.cargarRango(solicitud.fechaInicio(),
                        solicitud.horaInicioOMedianoche(), dias, solicitud.lotePedidos(),
                        solicitud.loteBloqueos()).conLoteMantenimiento(solicitud.loteMantenimiento()),
                solicitud.flotaOPorDefecto(), null, rangos);
        if (solicitud.lotePedidos() != null) {
            pedidos.vincularLote(solicitud.lotePedidos(), id);
        }
        if (solicitud.loteBloqueos() != null) {
            bloqueos.vincularLote(solicitud.loteBloqueos(), id);
        }
        if (solicitud.loteMantenimiento() != null) {
            mantenimiento.vincularLote(solicitud.loteMantenimiento(), id);
        }
        return mapeador.aRespuesta(motor);
    }
}
