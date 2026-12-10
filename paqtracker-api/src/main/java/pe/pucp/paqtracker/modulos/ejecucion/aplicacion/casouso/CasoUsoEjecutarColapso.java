package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.configuracion.PropiedadesDominio;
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
 * Implementa CU-17 Ejecutar la simulacion hasta el colapso: crea la ejecucion con reloj acelerado que
 * se detiene en el primer pedido que no se puede entregar a tiempo. No tiene horizonte fijo: arranca con los
 * dias configurados de datos y, al acercarse a su fin, carga otro tramo igual, hasta colapsar o hasta que se
 * acaben los pedidos. Queda CONFIGURADA.
 */
@Service
public class CasoUsoEjecutarColapso {

    private final CargadorDatosEscenario cargadorDatos;
    private final CreadorEjecucion creador;
    private final GeneradorIdSimulacion generadorId;
    private final MapeadorEjecucion mapeador;
    private final PropiedadesDominio propiedades;
    private final PuertoPedidos pedidos;
    private final PuertoBloqueos bloqueos;
    private final PuertoMantenimientoSubido mantenimiento;

    /**
     * @param cargadorDatos lector de los datos
     * @param creador       alta comun de ejecuciones
     * @param generadorId   correlativo secuencial para el identificador visible
     * @param mapeador      conversion a DTO
     * @param propiedades   parametros de la operacion
     * @param pedidos       pedidos guardados, donde el lote subido queda atado a la corrida
     * @param bloqueos      bloqueos guardados, donde el lote subido queda atado a la corrida
     * @param mantenimiento planes de mantenimiento subidos, donde el lote queda atado a la corrida
     */
    public CasoUsoEjecutarColapso(CargadorDatosEscenario cargadorDatos, CreadorEjecucion creador,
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
     * @param solicitud fecha de inicio y algoritmo; los dias de datos son los configurados
     * @return ejecucion creada, en estado CONFIGURADA
     */
    public RespuestaEjecucion ejecutar(SolicitudCreacionEjecucion solicitud) {
        int dias = propiedades.ejecucion().diasColapso();
        RangosSemaforo rangos = solicitud.rangosPropios();
        AlgoritmoPlanificacion algoritmo = AlgoritmoPlanificacion.desde(solicitud.algoritmo() == null
                ? propiedades.planificador().algoritmo() : solicitud.algoritmo());
        String id = generadorId.siguiente(TipoEscenario.COLAPSO_LOGISTICO);
        String nombre = solicitud.nombreOPorDefecto(id);
        MotorEjecucion motor = creador.crear(id, nombre,
                TipoEscenario.COLAPSO_LOGISTICO, algoritmo, solicitud.fechaInicio(),
                solicitud.horaInicioOMedianoche(), dias,
                solicitud.factorOPorDefecto(propiedades.ejecucion().factorColapso()), cargadorDatos.cargarRango(solicitud.fechaInicio(),
                        solicitud.horaInicioOMedianoche(), dias, solicitud.lotePedidos(),
                        solicitud.loteBloqueos()).conLoteMantenimiento(solicitud.loteMantenimiento()),
                solicitud.flotaOPorDefecto(),
                (lineaTiempo, desde, hasta, primerDia, ultimoDia) -> cargadorDatos.cargarTramo(lineaTiempo, desde,
                        hasta, primerDia, ultimoDia, solicitud.lotePedidos(), solicitud.loteBloqueos()),
                rangos);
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
