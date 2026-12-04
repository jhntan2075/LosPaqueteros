package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.comun.configuracion.PropiedadesDominio;
import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.ParametrosDominioApi;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteParametrosDominio;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteRangosSemaforo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.CodigosFlota;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.ServicioDifusion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DatosEscenario;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimiento;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimiento.MantenimientoFuente;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoMantenimientoSubido;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.SolicitudPreparacionSimulacion;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.VentanaMantenimiento;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.servicio.ServicioPlanificacion;
import pe.pucp.paqtracker.simulacion.SimulacionEnCurso;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;

/**
 * Arma un motor de ejecucion con todas sus piezas: simulacion (via el modulo de planificacion),
 * seguimiento de pedidos, reloj simulado y su ejecutor de un solo hilo.
 */
@Component
public class FabricaMotorEjecucion {

    private static final Logger LOGGER = LoggerFactory.getLogger(FabricaMotorEjecucion.class);
    private static final int MINUTOS_DIA = 1440;

    private final ServicioPlanificacion servicioPlanificacion;
    private final ServicioDifusion servicioDifusion;
    private final RepositorioEjecucion repositorio;
    private final PropiedadesDominio propiedades;
    private final FuenteRangosSemaforo semaforo;
    private final FuenteParametrosDominio parametros;
    private final PuertoPedidos pedidos;
    private final PuertoMantenimiento mantenimiento;
    private final PuertoMantenimientoSubido mantenimientoSubido;
    private final JsonMapper json;
    private final Clock relojPared;

    /**
     * @param servicioPlanificacion fachada de planificacion
     * @param servicioDifusion      fachada de difusion
     * @param repositorio           persistencia de ejecuciones
     * @param propiedades           parametros de la operacion
     * @param semaforo              rangos del semaforo vigentes, que cada motor consulta en vivo
     * @param parametros            parametros del dominio vigentes, que cada ejecucion copia al crearse
     * @param pedidos               pedidos guardados, donde el dia a dia escribe su avance
     * @param mantenimiento         plan de mantenimiento preventivo guardado
     * @param mantenimientoSubido   planes de mantenimiento subidos para una simulacion
     * @param json                  serializacion de los parametros que se guardan con cada ejecucion
     * @param relojPared            reloj real
     */
    public FabricaMotorEjecucion(ServicioPlanificacion servicioPlanificacion, ServicioDifusion servicioDifusion,
                                 RepositorioEjecucion repositorio, PropiedadesDominio propiedades,
                                 FuenteRangosSemaforo semaforo, FuenteParametrosDominio parametros,
                                 PuertoPedidos pedidos, PuertoMantenimiento mantenimiento,
                                 PuertoMantenimientoSubido mantenimientoSubido, JsonMapper json,
                                 Clock relojPared) {
        this.servicioPlanificacion = servicioPlanificacion;
        this.servicioDifusion = servicioDifusion;
        this.repositorio = repositorio;
        this.propiedades = propiedades;
        this.semaforo = semaforo;
        this.parametros = parametros;
        this.pedidos = pedidos;
        this.mantenimiento = mantenimiento;
        this.mantenimientoSubido = mantenimientoSubido;
        this.json = json;
        this.relojPared = relojPared;
    }

    /**
     * @param configuracion    parametros fijos de la ejecucion
     * @param datos            pedidos, bloqueos y linea de tiempo
     * @param detenerEnColapso verdadero para la simulacion hasta el colapso
     * @return motor configurado, aun sin preparar ni iniciar
     */
    public MotorEjecucion crear(ConfiguracionMotor configuracion, DatosEscenario datos, boolean detenerEnColapso) {
        return crear(configuracion, datos, detenerEnColapso, null);
    }

    /**
     * @param configuracion    parametros fijos de la ejecucion
     * @param datos            pedidos, bloqueos y linea de tiempo del primer tramo
     * @param detenerEnColapso verdadero para la simulacion hasta el colapso
     * @param tramos           de donde salen los tramos siguientes, en tramos del largo del primero; null para
     *                         un horizonte fijo
     * @return motor configurado, aun sin preparar ni iniciar
     */
    public MotorEjecucion crear(ConfiguracionMotor configuracion, DatosEscenario datos, boolean detenerEnColapso,
                                FuenteTramos tramos) {
        LineaTiempo lineaTiempo = datos.lineaTiempo();
        FuenteMantenimiento fuenteMantenimiento = fuenteMantenimiento(configuracion.tipoEscenario(),
                datos.loteMantenimiento());
        SimulacionEnCurso simulacion = servicioPlanificacion.prepararSimulacion(new SolicitudPreparacionSimulacion(
                datos.pedidos(), datos.bloqueos(), configuracion.algoritmo(), propiedades.planificador().semilla(),
                configuracion.saMinutos(), detenerEnColapso, configuracion.flota(), parametros.vigentes(),
                mantenimientosEntre(lineaTiempo, fuenteMantenimiento, lineaTiempo.aFecha(0).toLocalDate(),
                        lineaTiempo.aFecha(datos.horizonte()).toLocalDate())));
        int primerIdLibre = datos.pedidos().stream().mapToInt(Pedido::getId).max().orElse(-1) + 1;
        // Una simulacion lleva sus rangos fijos; el dia a dia sigue los globales, que el operador puede cambiar.
        RangosSemaforo rangosFijos = configuracion.rangosSemaforo();
        FuenteRangosSemaforo rangosDeLaEjecucion = rangosFijos == null ? semaforo : () -> rangosFijos;
        SeguimientoPedidos seguimiento = new SeguimientoPedidos(datos.lineaTiempo(), rangosDeLaEjecucion,
                CodigosFlota.de(simulacion.getFlota()), primerIdLibre, datos.entregadasPrevias());
        boolean diaADia = configuracion.tipoEscenario() == TipoEscenario.DIA_A_DIA;
        PersistenciaEjecucion persistencia = new PersistenciaEjecucion(repositorio,
                diaADia ? pedidos::registrarAvance : avances -> { }, datos.origenDatos(),
                propiedades.planificador().semilla(), parametrosVigentes(rangosDeLaEjecucion.vigentes()),
                datos.resultadoPrevio());
        RelojEjecucion reloj = new RelojEjecucion(relojPared, datos.minutoInicial(),
                configuracion.factorAceleracion());
        MotorEjecucion motor = new MotorEjecucion(configuracion, lineaTiempo, datos.minutoInicial(),
                datos.horizonte(), simulacion, seguimiento, reloj, relojPared, servicioDifusion, persistencia,
                crearEjecutor(configuracion.id()));
        if (tramos != null) {
            motor.fijarAmpliador(ampliadorPorTramos(simulacion, lineaTiempo, datos.horizonte(),
                    configuracion.dias(), tramos, fuenteMantenimiento));
        }
        return motor;
    }

    /**
     * Ampliador que carga tramos de {@code diasPorTramo} dias: pedidos y bloqueos de la fuente, mantenimientos
     * del plan guardado. Se detiene en el primer tramo sin pedidos, que marca el fin de los datos.
     */
    private AmpliadorHorizonte ampliadorPorTramos(SimulacionEnCurso simulacion, LineaTiempo lineaTiempo,
                                                  int horizonteInicial, int diasPorTramo, FuenteTramos tramos,
                                                  FuenteMantenimiento fuenteMantenimiento) {
        LocalDate[] ultimoCubierto = {lineaTiempo.aFecha(horizonteInicial - 1).toLocalDate()};
        return horizonteActual -> {
            int nuevoHorizonte = horizonteActual + Math.max(1, diasPorTramo) * MINUTOS_DIA;
            LocalDate primerDia = ultimoCubierto[0].plusDays(1);
            LocalDate ultimoDia = lineaTiempo.aFecha(nuevoHorizonte - 1).toLocalDate();
            CargadorDatosEscenario.TramoDatos tramo = tramos.cargar(lineaTiempo, horizonteActual, nuevoHorizonte,
                    primerDia, ultimoDia);
            if (tramo.pedidos().isEmpty()) {
                return Optional.empty();
            }
            servicioPlanificacion.ampliarSimulacion(simulacion, tramo.pedidos(), tramo.bloqueos(),
                    mantenimientosEntre(lineaTiempo, fuenteMantenimiento, primerDia, ultimoDia));
            ultimoCubierto[0] = ultimoDia;
            return Optional.of(new AmpliadorHorizonte.Ampliacion(nuevoHorizonte, tramo.pedidos()));
        };
    }

    /** De donde salen los mantenimientos de una ejecucion, dia por dia. */
    @FunctionalInterface
    private interface FuenteMantenimiento {
        List<MantenimientoFuente> entre(LocalDate desde, LocalDate hasta);
    }

    /**
     * El dia a dia usa el plan del sistema. Las simulaciones no traen mantenimiento precargado, igual que los
     * pedidos y bloqueos: solo el de los archivos subidos para la corrida, y sin archivos ninguno.
     */
    private FuenteMantenimiento fuenteMantenimiento(TipoEscenario tipo, String lote) {
        if (tipo == TipoEscenario.DIA_A_DIA) {
            return mantenimiento::entre;
        }
        return lote == null ? (desde, hasta) -> List.of() : (desde, hasta) -> mantenimientoSubido.entre(lote, desde, hasta);
    }

    /**
     * Mantenimientos preventivos guardados entre dos dias, en la linea de tiempo de la ejecucion: cada unidad
     * pasa en el taller su dia completo, de una medianoche a la siguiente.
     */
    private static List<VentanaMantenimiento> mantenimientosEntre(LineaTiempo lineaTiempo, FuenteMantenimiento fuente,
                                                                  LocalDate desde, LocalDate hasta) {
        ZoneId zona = lineaTiempo.getMinutoCero().getZone();
        return fuente.entre(desde, hasta).stream().map(m -> new VentanaMantenimiento(m.tipo(),
                m.correlativo(), (int) Math.floor(lineaTiempo.aMinuto(m.fecha().atStartOfDay(zona))),
                (int) Math.floor(lineaTiempo.aMinuto(m.fecha().plusDays(1).atStartOfDay(zona))))).toList();
    }

    /**
     * Parametros del dominio y rangos del semaforo con los que corre la ejecucion (los propios de la simulacion,
     * o los globales vigentes si es el dia a dia), para reproducirla. Si no se
     * pueden serializar se guarda la ejecucion sin ellos: no es motivo para no correrla.
     */
    private String parametrosVigentes(RangosSemaforo rangos) {
        try {
            return json.writeValueAsString(Map.of("dominio", ParametrosDominioApi.desde(parametros.vigentes()),
                    "semaforo", RangosSemaforoApi.desde(rangos)));
        } catch (JacksonException excepcion) {
            LOGGER.warn("No se pudieron serializar los parametros de la ejecucion", excepcion);
            return null;
        }
    }

    private static ScheduledExecutorService crearEjecutor(String idEjecucion) {
        return Executors.newSingleThreadScheduledExecutor(tarea -> {
            Thread hilo = new Thread(tarea, "motor-" + idEjecucion);
            hilo.setDaemon(true);
            return hilo;
        });
    }
}
