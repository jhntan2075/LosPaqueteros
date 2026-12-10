package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.lectura.CargadorBloqueos;
import pe.pucp.paqtracker.modelo.Averia;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.TipoAveria;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.AveriaEnCurso;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.ContextoInstantanea;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.PedidoEnMapa;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.CodigosFlota;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.NomenclaturaOperacion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.RecorridoCamino;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.ServicioDifusion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.AveriaProgramada;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DetallePedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.EstimacionAveria;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PlanEstable;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PuntoPlanificacion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RutaPlanificada;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroBloqueos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudAveriaEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudBloqueoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudPedidoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.AlmacenCierre;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ColapsoRegistrado;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.EstadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PedidoTardio;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ResultadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import pe.pucp.paqtracker.simulacion.AveriaAplicada;
import pe.pucp.paqtracker.simulacion.ColapsoLogistico;
import pe.pucp.paqtracker.simulacion.Desvio;
import pe.pucp.paqtracker.simulacion.ResultadoPaso;
import pe.pucp.paqtracker.simulacion.ResultadoSimulacion;
import pe.pucp.paqtracker.simulacion.SimulacionEnCurso;
import pe.pucp.paqtracker.simulacion.Trasbordo;
import pe.pucp.paqtracker.simulacion.UnidadEnTransito;
import java.util.ArrayList;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Supplier;

/**
 * Motor de una ejecucion: proceso continuo que corre en su propio hilo. En cada salto de consumo Sc
 * lee el reloj simulado, ejecuta los pasos Sa que correspondan (planificacion y despacho dentro del
 * nucleo), actualiza el seguimiento de pedidos y difunde la instantanea y los eventos.
 *
 * Todo el estado mutable (simulacion, seguimiento, reloj) se toca solo desde el hilo del motor; las
 * peticiones de otros hilos se encolan en ese hilo y esperan su resultado.
 */
public final class MotorEjecucion {

    private static final Logger LOGGER = LoggerFactory.getLogger(MotorEjecucion.class);
    private static final long ESPERA_MAXIMA_SEGUNDOS = 60;
    private static final long SIN_COMPUTO = -1L;
    private static final int SIN_PASO_DIFERIDO = -1;
    /** Tope de puntos por planificacion guardados para el informe (una semana a Sa = 30 min son 336). */
    static final int MAX_PUNTOS_PLANIFICACION = 2000;
    /** Cada cuanto tiempo real se guarda el resultado parcial, para no perderlo si la API se cae. */
    private static final Duration INTERVALO_GUARDADO = Duration.ofMinutes(1);

    /** Antes de que el reloj llegue a menos de un dia del horizonte se carga el tramo siguiente, si lo hay. */
    private static final int MARGEN_AMPLIACION_MINUTOS = 1440;

    private final ConfiguracionMotor configuracion;
    private final LineaTiempo lineaTiempo;
    /** Minuto en que termina la ejecucion; crece si un ampliador carga mas datos. */
    private int horizonte;
    /** Carga el tramo siguiente en la simulacion hasta el colapso; null si el horizonte es fijo o ya no hay datos. */
    private AmpliadorHorizonte ampliador;
    private final SimulacionEnCurso simulacion;
    private final SeguimientoPedidos seguimiento;
    private final RelojEjecucion reloj;
    private final Clock relojPared;
    private final ServicioDifusion difusion;
    private final PersistenciaEjecucion persistencia;
    private final ScheduledExecutorService ejecutor;
    private final int minutoInicial;
    private final CodigosFlota codigosFlota;
    private final Set<Integer> bloqueosVigentes = new HashSet<>();
    private final GestorEventos agenda = new GestorEventos();
    /** Averias aplicadas que siguen vigentes, por unidad; se difunden en cada instantanea. */
    private final Map<Integer, AveriaEnCurso> averiasEnCurso = new HashMap<>();
    private volatile EstadoEjecucion estado = EstadoEjecucion.CONFIGURADA;
    private volatile MensajeEstadoEjecucion ultimaInstantanea;
    /** Eventos ya difundidos, para quien abre la ejecucion tarde. */
    private final HistorialEventos historialEventos = new HistorialEventos();
    /** Plan vigente tras la ultima planificacion que termino sin colapso; null hasta la primera. */
    private volatile PlanEstable planEstable;
    /**
     * Un punto por planificacion, para los graficos del informe. Acotado: al llenarse se conserva uno de cada dos
     * (la forma de la curva se mantiene) y se registra cada vez la mitad de seguido.
     */
    private final List<PuntoPlanificacion> planificaciones = new ArrayList<>();
    private int pasoMuestreo = 1;
    private int planificacionesOmitidas;
    private int siguientePaso;
    /** Paso con planificacion pedido por un registro en un minuto que ya tuvo su paso, o SIN_PASO_DIFERIDO. */
    private int pasoDiferido = SIN_PASO_DIFERIDO;
    private long pasoSc;
    private Instant ultimoGuardado = Instant.MIN;

    /**
     * @param configuracion parametros fijos de la ejecucion
     * @param lineaTiempo   relacion entre minutos simulados y fechas
     * @param minutoInicial minuto en el que arranca el reloj
     * @param horizonte     minuto en el que termina la ejecucion
     * @param simulacion    simulacion preparada por el modulo de planificacion
     * @param seguimiento   seguimiento de pedidos de la ejecucion
     * @param reloj         reloj simulado
     * @param relojPared    reloj real
     * @param difusion      fachada de difusion
     * @param persistencia  lo que la ejecucion guarda de si misma
     * @param ejecutor      ejecutor de un solo hilo, propio de esta ejecucion
     */
    public MotorEjecucion(ConfiguracionMotor configuracion, LineaTiempo lineaTiempo, int minutoInicial,
                          int horizonte, SimulacionEnCurso simulacion, SeguimientoPedidos seguimiento,
                          RelojEjecucion reloj, Clock relojPared, ServicioDifusion difusion,
                          PersistenciaEjecucion persistencia, ScheduledExecutorService ejecutor) {
        this.configuracion = configuracion;
        this.lineaTiempo = lineaTiempo;
        this.horizonte = horizonte;
        this.simulacion = simulacion;
        this.seguimiento = seguimiento;
        this.reloj = reloj;
        this.relojPared = relojPared;
        this.difusion = difusion;
        this.persistencia = persistencia;
        this.ejecutor = ejecutor;
        this.minutoInicial = minutoInicial;
        this.siguientePaso = minutoInicial;
        this.codigosFlota = CodigosFlota.de(simulacion.getFlota());
    }

    /**
     * Le quita el horizonte fijo a la ejecucion: cerca de su fin, el ampliador carga el tramo siguiente de
     * datos, y la ejecucion termina solo al colapsar o cuando ya no hay mas datos. Se llama antes de iniciar.
     *
     * @param ampliador carga de los tramos siguientes
     */
    public void fijarAmpliador(AmpliadorHorizonte ampliador) {
        this.ampliador = ampliador;
    }

    /**
     * Guarda la ejecucion y difunde su primera instantanea, aun sin correr el reloj.
     */
    public void preparar() {
        enHiloMotor(() -> {
            guardar(null);
            difundirEstado();
            return null;
        });
    }

    /**
     * Arranca el reloj (si esta configurada) o lo reanuda (si esta pausada).
     *
     * @throws OperacionNoPermitidaException si la ejecucion ya corre o termino
     */
    public void iniciar() {
        enHiloMotor(() -> {
            if (estado != EstadoEjecucion.CONFIGURADA && estado != EstadoEjecucion.PAUSADA) {
                throw new OperacionNoPermitidaException("No se puede iniciar la ejecución "
                        + configuracion.id() + " en estado " + estado);
            }
            if (estado == EstadoEjecucion.CONFIGURADA) {
                ejecutor.scheduleWithFixedDelay(this::procesarTickProtegido, configuracion.scSegundos(),
                        configuracion.scSegundos(), TimeUnit.SECONDS);
            }
            reloj.correr();
            cambiarEstado(EstadoEjecucion.EN_CURSO);
            return null;
        });
    }

    /**
     * Detiene el reloj conservando el estado; se reanuda con {@link #iniciar()}.
     *
     * @throws OperacionNoPermitidaException si la ejecucion no esta en curso
     */
    public void pausar() {
        enHiloMotor(() -> {
            if (estado != EstadoEjecucion.EN_CURSO) {
                throw new OperacionNoPermitidaException("No se puede pausar la ejecución "
                        + configuracion.id() + " en estado " + estado);
            }
            reloj.pausar();
            cambiarEstado(EstadoEjecucion.PAUSADA);
            return null;
        });
    }

    /**
     * Termina la ejecucion antes de su horizonte.
     *
     * @throws OperacionNoPermitidaException si ya termino
     */
    public void detener() {
        enHiloMotor(() -> {
            if (estado.esTerminal()) {
                throw new OperacionNoPermitidaException("La ejecución " + configuracion.id() + " ya terminó");
            }
            terminar(EstadoEjecucion.FINALIZADA);
            return null;
        });
    }

    /**
     * Cambia la velocidad del reloj simulado de una simulacion en curso o pausada, para todos los que la
     * observan. El reloj sigue desde el minuto en que esta, sin saltos.
     *
     * @param factor velocidad k nueva, una de las permitidas
     * @throws OperacionNoPermitidaException si es la operacion dia a dia (tiempo real) o la ejecucion termino
     */
    public void cambiarVelocidad(double factor) {
        enHiloMotor(() -> {
            if (configuracion.tipoEscenario() == TipoEscenario.DIA_A_DIA) {
                throw new OperacionNoPermitidaException("La operación día a día corre en tiempo real: su"
                        + " velocidad no se cambia");
            }
            if (estado.esTerminal()) {
                throw new OperacionNoPermitidaException("La ejecución " + configuracion.id() + " ya terminó");
            }
            reloj.cambiarFactor(factor, minutoVisible());
            evento("VELOCIDAD_CAMBIADA", "Velocidad ×" + Math.round(factor),
                    lineaTiempo.aMilisegundos(minutoVisible()), Map.of("factorAceleracion", factor));
            guardar(null);
            difundirEstado();
            return null;
        });
    }

    /**
     * @return velocidad k vigente del reloj simulado
     */
    public double getFactorAceleracion() {
        return reloj.getFactorAceleracion();
    }

    /**
     * Registra un pedido en el instante actual del reloj (CU-01) y, si la ejecucion corre, replanifica
     * de inmediato en lugar de esperar al siguiente salto Sa (CU-12).
     *
     * @param solicitud datos del pedido, ya validados
     * @return pedido con su estado tras la replanificacion
     * @throws OperacionNoPermitidaException si la ejecucion ya termino
     */
    public ResultadoRegistroPedido registrarPedido(SolicitudPedidoEnVivo solicitud) {
        return enHiloMotor(() -> {
            validarQueNoTermino();
            int instante = (int) Math.floor(minutoVisible());
            Pedido pedido = agregarPedido(solicitud, instante);
            ResultadoPaso paso = replanificarAhora(instante);
            difundirEstado();
            boolean replanifico = paso != null && paso.huboPlanificacion();
            return new ResultadoRegistroPedido(configuracion.id(), seguimiento.pedido(pedido.getId(), instante),
                    replanifico, replanifico ? paso.getTiempoComputoMs() : SIN_COMPUTO,
                    paso == null ? 0 : paso.getUnidadesDespachadas().size());
        });
    }

    /**
     * Registra varios pedidos en el mismo instante del reloj y replanifica una sola vez: un archivo de 16 pedidos
     * corre el planificador una vez, no 16, y el plan los considera a todos juntos.
     *
     * @param solicitudes datos de los pedidos, ya validados
     * @return pedidos con su estado tras la replanificacion
     * @throws OperacionNoPermitidaException si la ejecucion ya termino
     */
    public ResultadoRegistroPedidos registrarPedidos(List<SolicitudPedidoEnVivo> solicitudes) {
        return enHiloMotor(() -> {
            validarQueNoTermino();
            int instante = (int) Math.floor(minutoVisible());
            List<Pedido> pedidos = solicitudes.stream().map(solicitud -> agregarPedido(solicitud, instante)).toList();
            ResultadoPaso paso = replanificarAhora(instante);
            difundirEstado();
            boolean replanifico = paso != null && paso.huboPlanificacion();
            return new ResultadoRegistroPedidos(configuracion.id(),
                    pedidos.stream().map(pedido -> seguimiento.pedido(pedido.getId(), instante)).toList(),
                    replanifico, replanifico ? paso.getTiempoComputoMs() : SIN_COMPUTO,
                    paso == null ? 0 : paso.getUnidadesDespachadas().size());
        });
    }

    private void validarQueNoTermino() {
        if (estado.esTerminal()) {
            throw new OperacionNoPermitidaException("La ejecución " + configuracion.id() + " ya terminó");
        }
    }

    private Pedido agregarPedido(SolicitudPedidoEnVivo solicitud, int instante) {
        int id = solicitud.idPedido() == null ? seguimiento.reservarId() : solicitud.idPedido();
        Pedido pedido = new Pedido(id, new Nodo(solicitud.x(), solicitud.y()), solicitud.cantidad(), instante,
                solicitud.plazoMinutos(), solicitud.cliente());
        simulacion.agregarPedido(pedido);
        seguimiento.registrar(pedido);
        return pedido;
    }

    /**
     * Si la ejecucion corre, ejecuta un paso en el instante del registro. Si ese minuto ya tuvo su paso, no
     * corre otro en el minuto siguiente de inmediato: lo deja agendado y lo ejecuta el tick cuando el reloj
     * llega a ese minuto. Antes se corria al instante en el minuto siguiente; con varios registros por minuto
     * el nucleo se adelantaba al reloj y las unidades despachadas "en el futuro" se dibujaban en su almacen de
     * destino antes de salir. Los registros de un mismo minuto se planifican juntos, como mucho un minuto
     * despues.
     *
     * @return paso ejecutado, o null si la ejecucion no corre o el paso quedo agendado
     */
    private ResultadoPaso replanificarAhora(int instante) {
        if (estado != EstadoEjecucion.EN_CURSO || simulacion.estaDetenida()) {
            return null;
        }
        if (instante <= simulacion.getUltimoInstante()) {
            diferirPaso(simulacion.getUltimoInstante() + 1);
            return null;
        }
        ResultadoPaso paso = ejecutarPaso(instante);
        descartarPasosHasta(instante);
        return paso;
    }

    /**
     * Como {@link #replanificarAhora}, pero sin diferir: si el minuto ya tuvo su paso, corre uno en el minuto
     * siguiente en el acto. Lo usan los bloqueos, que deben re-trazar ya a las unidades que los cruzan e informar
     * cuantas; se registran en una sola llamada, asi que no adelantan el nucleo mas de un minuto.
     *
     * @return paso ejecutado, o null si la ejecucion no corre
     */
    private ResultadoPaso replanificarSinDiferir(int instante) {
        if (estado != EstadoEjecucion.EN_CURSO || simulacion.estaDetenida()) {
            return null;
        }
        int instantePaso = Math.max(instante, simulacion.getUltimoInstante() + 1);
        ResultadoPaso paso = ejecutarPaso(instantePaso);
        descartarPasosHasta(instantePaso);
        return paso;
    }

    /** Agenda un paso con planificacion para el instante dado; si ya habia uno, queda el mas temprano. */
    private void diferirPaso(int instante) {
        if (pasoDiferido == SIN_PASO_DIFERIDO || instante < pasoDiferido) {
            pasoDiferido = instante;
        }
    }

    /** Instante del proximo paso con planificacion: el siguiente Sa o el paso diferido, el que llegue antes. */
    private int proximoPaso() {
        return pasoDiferido == SIN_PASO_DIFERIDO ? siguientePaso : Math.min(siguientePaso, pasoDiferido);
    }

    /** Da por cubiertos los pasos con planificacion hasta el instante dado, que ya tuvo su paso. */
    private void descartarPasosHasta(int instante) {
        while (siguientePaso <= instante) {
            siguientePaso += configuracion.saMinutos();
        }
        if (pasoDiferido != SIN_PASO_DIFERIDO && pasoDiferido <= instante) {
            pasoDiferido = SIN_PASO_DIFERIDO;
        }
    }

    /**
     * Registra bloqueos en vivo en la operacion dia a dia. Rigen de inmediato para lo que se planifique y, si la
     * ejecucion corre, se replanifica en ese momento (CLAUDE.md §4): el paso re-traza las unidades en ruta cuyo
     * camino pendiente cruza un bloqueo nuevo y planifica la cola con la malla nueva. Todos o ninguno: si uno es
     * invalido no se registra ninguno.
     *
     * @param solicitudes bloqueos en minutos de la linea de tiempo de la ejecucion
     * @return bloqueos registrados y el efecto de la replanificacion
     * @throws OperacionNoPermitidaException si la ejecucion no es el dia a dia o ya termino
     * @throws SolicitudInvalidaException    si un bloqueo es invalido o ya termino su vigencia
     */
    public ResultadoRegistroBloqueos registrarBloqueos(List<SolicitudBloqueoEnVivo> solicitudes) {
        return enHiloMotor(() -> {
            validarQueAdmiteBloqueos();
            int instante = (int) Math.floor(minutoVisible());
            List<Bloqueo> bloqueos = new ArrayList<>();
            for (int i = 0; i < solicitudes.size(); i++) {
                bloqueos.add(crearBloqueo(solicitudes.get(i), instante, i + 1));
            }
            int primerId = simulacion.getBloqueos().size();
            simulacion.agregarBloqueos(bloqueos);
            for (int i = 0; i < bloqueos.size(); i++) {
                Bloqueo bloqueo = bloqueos.get(i);
                evento("BLOQUEO_REGISTRADO", "Bloqueo " + (primerId + i) + " registrado: "
                        + solicitudes.get(i).puntos() + ", vigente hasta "
                        + lineaTiempo.formatear(bloqueo.getInstanteFin()), lineaTiempo.aMilisegundos(instante),
                        Map.of("bloqueoId", primerId + i, "puntos", solicitudes.get(i).puntos()));
            }
            ResultadoPaso paso = replanificarSinDiferir(instante);
            difundirEstado();
            return new ResultadoRegistroBloqueos(configuracion.id(),
                    YearMonth.from(lineaTiempo.getMinutoCero()), solicitudes, paso != null && paso.huboPlanificacion(),
                    paso == null ? 0 : paso.getRutasRecalculadas().size());
        });
    }

    private void validarQueAdmiteBloqueos() {
        if (configuracion.tipoEscenario() != TipoEscenario.DIA_A_DIA) {
            throw new OperacionNoPermitidaException("La ejecución " + configuracion.id()
                    + " es una simulación: sus bloqueos se suben con el archivo al crearla");
        }
        if (estado.esTerminal() || simulacion.estaDetenida()) {
            throw new OperacionNoPermitidaException("La ejecución " + configuracion.id() + " ya terminó");
        }
    }

    private static Bloqueo crearBloqueo(SolicitudBloqueoEnVivo solicitud, int instante, int numero) {
        Bloqueo bloqueo;
        try {
            bloqueo = CargadorBloqueos.crear(solicitud.inicioMinuto(), solicitud.finMinuto(), solicitud.puntos());
            CargadorBloqueos.validarBloqueo(bloqueo);
        } catch (IllegalArgumentException excepcion) {
            throw new SolicitudInvalidaException("Bloqueo " + numero + ": " + excepcion.getMessage(), excepcion);
        }
        if (bloqueo.getInstanteFin() <= instante) {
            throw new SolicitudInvalidaException("Bloqueo " + numero + ": su vigencia ya terminó");
        }
        return bloqueo;
    }

    /**
     * Registra una averia en el instante actual del reloj o en uno futuro (CU-13, B07-B09). Valida la
     * averia contra el estado de la ejecucion y la encola en la agenda. Si es para "ahora" y la ejecucion corre,
     * se aplica de inmediato, en este mismo registro, como un pedido nuevo: la unidad ya figura averiada en la
     * instantanea que se difunde y su carga queda reparada (trasvase o respaldo); la cola se replanifica un minuto
     * despues, como con un pedido nuevo, sin esperar al siguiente Sa. Si es para un instante futuro, o la ejecucion esta pausada, espera en la agenda: el motor la aplica en el
     * primer salto Sc que alcanza su instante y mientras tanto se puede cancelar.
     *
     * @param solicitud unidad, tipo e instante opcional de la averia
     * @return averia programada, con su instante y su reincorporacion estimada
     * @throws OperacionNoPermitidaException si el escenario no admite averias, la ejecucion no esta en
     *                                       curso ni pausada, o la unidad ya esta averiada
     * @throws RecursoNoEncontradoException  si la unidad no pertenece a la flota de la ejecucion
     */
    public AveriaProgramada programarAveria(SolicitudAveriaEnVivo solicitud) {
        return enHiloMotor(() -> {
            validarQueAdmiteAverias();
            int idVehiculo = codigosFlota.idDe(solicitud.codigoUnidad()).orElseThrow(() ->
                    new RecursoNoEncontradoException("unidad", solicitud.codigoUnidad() + " en la ejecución "
                            + configuracion.id()));
            Vehiculo vehiculo = buscarVehiculo(idVehiculo);
            String codigo = codigosFlota.codigo(vehiculo);
            if (vehiculo.getEstado() == EstadoVehiculo.AVERIADA || agenda.tieneAveriaPendiente(idVehiculo)
                    || simulacion.tieneAveriaPendiente(idVehiculo)) {
                throw new OperacionNoPermitidaException("La unidad " + codigo + " ya está averiada");
            }
            if (vehiculo.getEstado() == EstadoVehiculo.EN_MANTENIMIENTO) {
                throw new OperacionNoPermitidaException("La unidad " + codigo
                        + " está en mantenimiento preventivo: no opera hoy");
            }
            int instante = instanteSolicitado(solicitud.instanteMs());
            agenda.encolar(new GestorEventos.EventoAveria(idVehiculo, solicitud.tipo(), instante));
            Averia averia = new Averia(instante, idVehiculo, solicitud.tipo(), simulacion.getDuracionesAveria());
            boolean aplicada = solicitud.instanteMs() == null && estado == EstadoEjecucion.EN_CURSO;
            if (aplicada) {
                aplicarAveriaAhora(instante);
            }
            return new AveriaProgramada(configuracion.id(), codigo, solicitud.tipo().getNumero(),
                    lineaTiempo.aMilisegundos(instante),
                    lineaTiempo.aMilisegundos(averia.getInstanteReincorporacion()),
                    averia.tieneTraslado() ? lineaTiempo.aMilisegundos(averia.getInstanteTraslado()) : null,
                    aplicada);
        });
    }

    /**
     * Deshace la averia programada de una unidad mientras el motor aun no la aplica.
     *
     * @param codigoUnidad codigo visible de la unidad
     * @throws RecursoNoEncontradoException  si la unidad no existe en la ejecucion
     * @throws OperacionNoPermitidaException si la unidad no tiene una averia por aplicarse (ya se aplico)
     */
    public void cancelarAveria(String codigoUnidad) {
        enHiloMotor(() -> {
            int idVehiculo = codigosFlota.idDe(codigoUnidad).orElseThrow(() ->
                    new RecursoNoEncontradoException("unidad", codigoUnidad + " en la ejecución " + configuracion.id()));
            if (!agenda.cancelar(idVehiculo)) {
                throw new OperacionNoPermitidaException("La avería de " + codigoUnidad
                        + " ya se aplico: no se puede deshacer");
            }
            return null;
        });
    }

    /**
     * Cuando se aplicaria y cuando volveria a operar una unidad si ahora se registrara una averia de cada
     * tipo. No registra nada: es la misma cuenta que {@link #programarAveria}.
     *
     * @return una estimacion por tipo, de 1 a 3
     */
    public List<EstimacionAveria> estimarAverias() {
        return enHiloMotor(() -> {
            int instante = instanteParaAveria();
            return Arrays.stream(TipoAveria.values()).map(tipo -> {
                Averia averia = new Averia(instante, -1, tipo, simulacion.getDuracionesAveria());
                return new EstimacionAveria(tipo.getNumero(), lineaTiempo.aMilisegundos(instante),
                        lineaTiempo.aMilisegundos(averia.getInstanteReincorporacion()),
                        averia.tieneTraslado() ? lineaTiempo.aMilisegundos(averia.getInstanteTraslado()) : null);
            }).toList();
        });
    }

    /**
     * Minuto en que ocurre una averia pedida para el instante dado. Un instante que ya paso por menos de un
     * minuto (la demora entre el formulario y la API) se toma como "ahora".
     *
     * @param instanteMs instante simulado pedido, en epoch ms; null para "ahora"
     * @return minuto de la averia
     * @throws SolicitudInvalidaException si el instante ya paso o cae despues del fin de la ejecucion
     */
    private int instanteSolicitado(Long instanteMs) {
        int minimo = instanteParaAveria();
        if (instanteMs == null) {
            return minimo;
        }
        ZonedDateTime fecha = Instant.ofEpochMilli(instanteMs).atZone(lineaTiempo.getMinutoCero().getZone());
        int pedido = (int) Math.ceil(lineaTiempo.aMinuto(fecha));
        if (pedido < Math.floor(minutoVisible()) - 1) {
            throw new SolicitudInvalidaException("El instante de la avería (" + LineaTiempo.formatear(fecha)
                    + ") ya pasó: elija ahora o un instante futuro del reloj simulado");
        }
        if (pedido > horizonte) {
            throw new SolicitudInvalidaException("El instante de la avería (" + LineaTiempo.formatear(fecha)
                    + ") es posterior al fin de la ejecución (" + lineaTiempo.formatear(horizonte) + ")");
        }
        return Math.max(pedido, minimo);
    }

    /** Primer minuto en que el motor puede aplicar una averia registrada ahora. */
    private int instanteParaAveria() {
        return Math.max((int) Math.floor(minutoVisible()), simulacion.getUltimoInstante() + 1);
    }

    /**
     * @return todos los pedidos registrados en la ejecucion, con su estado (CU-04)
     */
    public List<PedidoEnMapa> consultarPedidos() {
        return enHiloMotor(() -> seguimiento.todos(minutoVisible()));
    }

    /**
     * @param idPedido identificador del pedido en la ejecucion
     * @return pedido con su trazabilidad (LE-077), o vacio si no esta registrado
     */
    public Optional<DetallePedido> consultarPedido(int idPedido) {
        return enHiloMotor(() -> seguimiento.detalle(idPedido, minutoVisible()));
    }

    /**
     * @return la ultima planificacion estable (G08-G10); si la ejecucion colapso despues, lleva los datos del
     *         colapso. Vacio si todavia no hubo ninguna planificacion
     */
    public Optional<PlanEstable> consultarPlanEstable() {
        return enHiloMotor(() -> {
            if (planEstable == null) {
                return Optional.<PlanEstable>empty();
            }
            Optional<ColapsoLogistico> colapso = simulacion.getResultado().getColapso();
            return Optional.of(colapso.map(c -> planEstable.conColapso(new PlanEstable.ColapsoPlan(
                    lineaTiempo.aMilisegundos(c.getInstante()), NomenclaturaOperacion.codigoPedido(c.getIdPedido()),
                    c.getCausa().name()))).orElse(planEstable));
        });
    }

    /**
     * Foto consistente del estado en vivo para el informe de la simulacion.
     *
     * @param globales rangos del semaforo globales, por si esta ejecucion no tiene propios
     * @return foto con metricas, colapso, almacenes, top 10 de tardios, plan estable e instante alcanzado
     */
    public FotoInformeEnVivo consultarInforme(RangosSemaforo globales) {
        return enHiloMotor(() -> {
            ResultadoEjecucion metricas = persistencia.resultadoPrevio()
                    .sumar(MetricasEjecucion.de(simulacion, seguimiento));
            ColapsoRegistrado colapso = MetricasEjecucion.colapso(simulacion.getResultado(), lineaTiempo, codigosFlota);
            RangosSemaforo rangos = configuracion.rangosSemaforo() != null ? configuracion.rangosSemaforo() : globales;
            List<AlmacenCierre> almacenes = MetricasEjecucion.almacenes(simulacion, rangos);
            List<PedidoTardio> tardios = seguimiento.pedidosTardios(10, colapso);
            PlanEstable plan = planEstable == null ? null
                    : simulacion.getResultado().getColapso().map(c -> planEstable.conColapso(new PlanEstable.ColapsoPlan(
                            lineaTiempo.aMilisegundos(c.getInstante()), NomenclaturaOperacion.codigoPedido(c.getIdPedido()),
                            c.getCausa().name()))).orElse(planEstable);
            return new FotoInformeEnVivo(metricas, colapso, almacenes, tardios, plan, seguimiento.ultimoTaMs(),
                    lineaTiempo.aFecha(minutoVisible()).toInstant(), persistencia.origenDatos(),
                    persistencia.semilla());
        });
    }

    /** Foto inmutable de una ejecucion viva para armar su informe. */
    public record FotoInformeEnVivo(ResultadoEjecucion metricas, ColapsoRegistrado colapso,
                                    List<AlmacenCierre> almacenes, List<PedidoTardio> tardios,
                                    PlanEstable plan, long ultimoTaMs, Instant relojAlcanzado,
                                    String origenDatos, Long semilla) {
    }

    /**
     * Procesa un tick en el hilo del motor y espera a que termine. Permite a las pruebas avanzar el
     * motor de forma determinista sin competir con el tick programado.
     */
    void procesarTickAhora() {
        enHiloMotor(() -> {
            procesarTick();
            return null;
        });
    }

    /**
     * Las averias se registran a mano durante la operacion dia a dia y la simulacion de periodo (CU-13);
     * la simulacion hasta el colapso corre sin intervencion del operador. La ejecucion debe haber
     * arrancado y no haber terminado.
     */
    private void validarQueAdmiteAverias() {
        if (configuracion.tipoEscenario() == TipoEscenario.COLAPSO_LOGISTICO) {
            throw new OperacionNoPermitidaException("La ejecución " + configuracion.id()
                    + " es una simulación hasta el colapso: las averías se registran solo en la operación día a"
                    + " día y en la simulación de periodo");
        }
        if (estado != EstadoEjecucion.EN_CURSO && estado != EstadoEjecucion.PAUSADA) {
            throw new OperacionNoPermitidaException("La ejecución " + configuracion.id()
                    + " no está activa (estado " + estado + "): solo admite averías en curso o pausada");
        }
    }

    private Vehiculo buscarVehiculo(int idVehiculo) {
        return simulacion.getFlota().stream().filter(vehiculo -> vehiculo.getId() == idVehiculo).findFirst()
                .orElseThrow(() -> new IllegalStateException("La unidad " + idVehiculo + " no está en la flota"));
    }

    /**
     * Entrega a la simulacion las averias encoladas cuyo instante ya llego y ejecuta de inmediato un paso
     * que las aplica (disparo por evento). Ese paso repara solo lo que la averia afecta; la cola se planifica
     * en el siguiente Sa. Si el ultimo paso ya cayo en el instante de la averia, se aplica un minuto
     * despues: un paso no puede repetir su instante.
     *
     * @param minuto minuto simulado actual
     */
    private void aplicarEventosAgendados(double minuto) {
        List<GestorEventos.EventoAveria> eventos = agenda.entregarHasta(minuto);
        if (eventos.isEmpty() || simulacion.estaDetenida()) {
            return;
        }
        int instantePaso = simulacion.getUltimoInstante() + 1;
        for (GestorEventos.EventoAveria evento : eventos) {
            int instante = Math.max(evento.instante(), simulacion.getUltimoInstante() + 1);
            simulacion.agregarAveria(new Averia(instante, evento.idVehiculo(), evento.tipo(),
                    simulacion.getDuracionesAveria()));
            instantePaso = Math.max(instantePaso, instante);
        }
        ejecutarPaso(instantePaso, false);
        // Este paso no planifica: un registro que esperaba planificarse en este minuto pasa al siguiente.
        boolean diferidoPendiente = pasoDiferido != SIN_PASO_DIFERIDO && pasoDiferido <= instantePaso;
        descartarPasosHasta(instantePaso);
        if (diferidoPendiente) {
            diferirPaso(instantePaso + 1);
        }
    }

    /**
     * Aplica ya las averias que vencen en el instante dado, sin esperar al siguiente salto Sc, y difunde el
     * resultado. Si el ultimo paso ya cayo en el minuto visible, el instante es el siguiente (un paso no puede
     * repetir el suyo), por eso se entrega la agenda hasta ese instante y no solo hasta el reloj.
     *
     * @param instante minuto simulado de la averia recien registrada
     */
    private void aplicarAveriaAhora(int instante) {
        aplicarEventosAgendados(Math.max(minutoVisible(), instante));
        // La unidad averiada ya no puede tomar lo que se le habia previsto: la cola se replanifica en el siguiente
        // minuto (el paso de la averia no planifica) y se agrupa con los demas registros de ese minuto.
        if (!simulacion.estaDetenida()) {
            diferirPaso(simulacion.getUltimoInstante() + 1);
        }
        difundirEstado();
    }

    /**
     * Procesa un salto de consumo: aplica los eventos agendados, ejecuta los pasos Sa vencidos y difunde
     * la instantanea.
     */
    private void procesarTick() {
        if (estado != EstadoEjecucion.EN_CURSO) {
            return;
        }
        ampliarSiHaceFalta();
        double minuto = minutoVisible();
        aplicarEventosAgendados(minuto);
        int pasos = 0;
        while (proximoPaso() <= minuto && pasos < configuracion.maxPasosPorTick() && !simulacion.estaDetenida()) {
            int instante = proximoPaso();
            ejecutarPaso(instante);
            descartarPasosHasta(instante);
            pasos++;
            if (ampliarSiHaceFalta()) {
                minuto = minutoVisible();
            }
        }
        if (simulacion.estaDetenida()) {
            terminar(EstadoEjecucion.COLAPSADA);
        } else if (siguientePaso > horizonte) {
            simulacion.cerrar(horizonte);
            terminar(EstadoEjecucion.FINALIZADA);
        } else {
            difundirCambiosDeBloqueos(minuto);
            difundirEstado();
            guardarSiCorresponde();
        }
    }

    /**
     * Si la ejecucion no tiene horizonte fijo y el reloj se acerca a su fin, carga el tramo siguiente de datos.
     * Cuando ya no quedan datos, la ejecucion vuelve a tener horizonte fijo y termina al llegar a el.
     *
     * @return verdadero si el horizonte crecio
     */
    private boolean ampliarSiHaceFalta() {
        boolean amplio = false;
        while (ampliador != null && siguientePaso + MARGEN_AMPLIACION_MINUTOS > horizonte) {
            Optional<AmpliadorHorizonte.Ampliacion> ampliacion = ampliador.ampliar(horizonte);
            if (ampliacion.isEmpty() || ampliacion.get().horizonte() <= horizonte) {
                LOGGER.info("Ejecucion {}: no hay mas datos despues de {}; termina ahi si no colapsa antes",
                        configuracion.id(), lineaTiempo.formatear(horizonte));
                ampliador = null;
                break;
            }
            ampliacion.get().pedidos().forEach(seguimiento::registrar);
            horizonte = ampliacion.get().horizonte();
            amplio = true;
            LOGGER.info("Ejecucion {}: {} pedidos mas, ahora hasta {}", configuracion.id(),
                    ampliacion.get().pedidos().size(), lineaTiempo.formatear(horizonte));
        }
        return amplio;
    }

    /**
     * Compara los bloqueos vigentes con los del tick anterior y difunde los que empiezan y terminan.
     */
    private void difundirCambiosDeBloqueos(double minuto) {
        int instante = (int) Math.floor(minuto);
        List<Bloqueo> bloqueos = simulacion.getBloqueos();
        for (int id = 0; id < bloqueos.size(); id++) {
            boolean vigente = bloqueos.get(id).estaVigente(instante);
            if (vigente && bloqueosVigentes.add(id)) {
                evento("BLOQUEO_INICIADO", "Bloqueo " + id + " vigente hasta "
                        + lineaTiempo.formatear(bloqueos.get(id).getInstanteFin()),
                        lineaTiempo.aMilisegundos(bloqueos.get(id).getInstanteInicio()), Map.of("bloqueoId", id));
            } else if (!vigente && bloqueosVigentes.remove(id)) {
                evento("BLOQUEO_LEVANTADO", "Bloqueo " + id + " levantado",
                        lineaTiempo.aMilisegundos(bloqueos.get(id).getInstanteFin()), Map.of("bloqueoId", id));
            }
        }
    }

    /**
     * Ejecuta {@link #procesarTick()} desde el ejecutor programado. Es el borde del proceso continuo:
     * si un tick falla se registra y el motor sigue con el siguiente, en lugar de morir en silencio.
     */
    private void procesarTickProtegido() {
        try {
            procesarTick();
        } catch (RuntimeException excepcion) {
            LOGGER.error("Fallo el tick de la ejecucion {}", configuracion.id(), excepcion);
        }
    }

    private ResultadoPaso ejecutarPaso(int instante) {
        return ejecutarPaso(instante, true);
    }

    private ResultadoPaso ejecutarPaso(int instante, boolean planificar) {
        ResultadoPaso paso = simulacion.avanzar(instante, planificar);
        List<Tramo> completados = seguimiento.aplicar(paso);
        persistencia.avance().accept(seguimiento.tomarCambios());
        if (paso.huboPlanificacion() && !paso.isColapsoDeclarado()) {
            planEstable = construirPlanEstable(paso);
        }
        if (paso.huboPlanificacion()) {
            registrarPlanificacion(paso);
        }
        difundirEventos(paso, completados);
        return paso;
    }

    private void registrarPlanificacion(ResultadoPaso paso) {
        if (++planificacionesOmitidas < pasoMuestreo) {
            return;
        }
        planificacionesOmitidas = 0;
        planificaciones.add(new PuntoPlanificacion(lineaTiempo.aMilisegundos(paso.getInstante()),
                paso.getTiempoComputoMs(), simulacion.getCola().size(), simulacion.getUnidadesEnTransito().size(),
                paso.getUnidadesDespachadas().size()));
        if (planificaciones.size() >= MAX_PUNTOS_PLANIFICACION) {
            List<PuntoPlanificacion> mitad = new ArrayList<>();
            for (int i = 0; i < planificaciones.size(); i += 2) {
                mitad.add(planificaciones.get(i));
            }
            planificaciones.clear();
            planificaciones.addAll(mitad);
            pasoMuestreo *= 2;
        }
    }

    /**
     * @return un punto por planificacion (o una muestra pareja si fueron demasiadas), en orden de tiempo
     */
    public List<PuntoPlanificacion> consultarPlanificaciones() {
        return enHiloMotor(() -> List.copyOf(planificaciones));
    }

    /**
     * Copia el plan vigente tras un paso que planifico: cada unidad en transito con entregas pendientes, en el
     * orden de su ruta, y los pedidos que quedaron en la cola.
     */
    private PlanEstable construirPlanEstable(ResultadoPaso paso) {
        int instante = paso.getInstante();
        List<RutaPlanificada> rutas = new ArrayList<>();
        for (UnidadEnTransito transito : simulacion.getUnidadesEnTransito()) {
            List<RutaPlanificada.ParadaPlanificada> paradas = new ArrayList<>();
            int carga = 0;
            int distancia = 0;
            int regreso = transito.getSalida();
            for (Tramo tramo : transito.getTramos()) {
                distancia += tramo.getDistancia();
                regreso = Math.max(regreso, tramo.getLlegada());
                if (tramo.esEntrega() && tramo.getLlegada() > instante) {
                    carga += tramo.getCantidad();
                    paradas.add(new RutaPlanificada.ParadaPlanificada(
                            NomenclaturaOperacion.codigoPedido(tramo.getIdPedido()),
                            RecorridoCamino.coordenada(tramo.getDestino()), tramo.getCantidad(),
                            lineaTiempo.aMilisegundos(tramo.getLlegada()),
                            lineaTiempo.aMilisegundos(seguimiento.horaLimite(tramo.getIdPedido()))));
                }
            }
            if (!paradas.isEmpty()) {
                Vehiculo vehiculo = transito.getVehiculo();
                rutas.add(new RutaPlanificada(codigosFlota.codigo(vehiculo),
                        NomenclaturaOperacion.tipoUnidad(vehiculo.getTipo()),
                        NomenclaturaOperacion.codigoAlmacen(transito.getOrigen()),
                        lineaTiempo.aMilisegundos(transito.getSalida()), lineaTiempo.aMilisegundos(regreso),
                        distancia, carga, vehiculo.getCapacidad(), List.copyOf(paradas)));
            }
        }
        rutas.sort((a, b) -> Long.compare(a.salidaMs(), b.salidaMs()) != 0
                ? Long.compare(a.salidaMs(), b.salidaMs()) : a.unidad().compareTo(b.unidad()));
        List<String> sinAsignar = simulacion.getCola().stream()
                .map(pedido -> NomenclaturaOperacion.codigoPedido(pedido.getId())).toList();
        return new PlanEstable(configuracion.id(), configuracion.tipoEscenario().name(),
                configuracion.algoritmo().name(), lineaTiempo.aMilisegundos(instante), paso.getTiempoComputoMs(),
                paso.getUnidadesDespachadas().size(), List.copyOf(rutas), sinAsignar, null);
    }

    private void difundirEventos(ResultadoPaso paso, List<Tramo> completados) {
        long instanteMs = lineaTiempo.aMilisegundos(paso.getInstante());
        for (Pedido pedido : paso.getPedidosIncorporados()) {
            String codigo = NomenclaturaOperacion.codigoPedido(pedido.getId());
            evento("NUEVO_PEDIDO", "Pedido " + codigo + " registrado: " + pedido.getCantidad() + " paquetes a "
                    + pedido.getDestino(), instanteMs, Map.of("codigoPedido", codigo));
        }
        paso.getAveriasAplicadas().forEach(this::difundirAveria);
        for (Vehiculo vehiculo : paso.getUnidadesReincorporadas()) {
            averiasEnCurso.remove(vehiculo.getId());
            String codigo = codigosFlota.codigo(vehiculo);
            evento("UNIDAD_REINCORPORADA", "Unidad " + codigo + " reincorporada tras su avería", instanteMs,
                    Map.of("unidad", codigo, "estado", vehiculo.getEstado().name()));
        }
        paso.getDesvios().forEach(this::difundirDesvio);
        for (UnidadEnTransito recorrido : paso.getRutasRecalculadas()) {
            String unidad = codigosFlota.codigo(recorrido.getVehiculo());
            evento("RUTA_RECALCULADA", "Unidad " + unidad + " rodea un bloqueo nuevo; vuelve al almacén a las "
                    + lineaTiempo.formatear(recorrido.getLibreEn()), instanteMs, Map.of("unidad", unidad,
                    "ubicacion", RecorridoCamino.coordenada(recorrido.ubicacionEn(paso.getInstante())),
                    "regresoMs", lineaTiempo.aMilisegundos(recorrido.getLibreEn())));
        }
        if (paso.huboPlanificacion()) {
            evento("PLAN_ACTUALIZADO", "Planificación en " + paso.getTiempoComputoMs() + " ms: "
                    + paso.getUnidadesDespachadas().size() + " unidades despachadas", instanteMs,
                    Map.of("tiempoComputoMs", paso.getTiempoComputoMs(),
                            "unidadesDespachadas", paso.getUnidadesDespachadas().size(),
                            "pedidosEnEspera", simulacion.getCola().size(),
                            "unidadesEnRuta", simulacion.getUnidadesEnTransito().size()));
        }
        for (Tramo tramo : completados) {
            boolean aTiempo = tramo.getLlegada() <= seguimiento.horaLimite(tramo.getIdPedido());
            String codigo = NomenclaturaOperacion.codigoPedido(tramo.getIdPedido());
            evento("PEDIDO_ENTREGADO", "Pedido " + codigo + (aTiempo ? " entregado a tiempo" : " entregado tarde"),
                    lineaTiempo.aMilisegundos(tramo.getLlegada()), Map.of("codigoPedido", codigo, "aTiempo", aTiempo));
        }
        if (paso.isColapsoDeclarado()) {
            ColapsoLogistico colapso = simulacion.getResultado().getColapso().orElseThrow();
            String codigo = NomenclaturaOperacion.codigoPedido(colapso.getIdPedido());
            evento("ALERTA_COLAPSO", "Colapso logístico: el pedido " + codigo + " no se puede entregar a tiempo",
                    instanteMs, detalleColapso(colapso, codigo));
        }
    }

    /**
     * Difunde una averia aplicada: unidad, tipo, punto en que quedo, si conserva su carga (tipo 1 en ruta),
     * pedidos que vuelven a planificarse (tipo 2 y 3) y cuando se traslada y se reincorpora.
     */
    private void difundirAveria(AveriaAplicada aplicada) {
        Averia averia = aplicada.averia();
        String codigo = codigosFlota.codigo(aplicada.vehiculo());
        List<String> pedidos = aplicada.entregasLiberadas().stream()
                .map(entrega -> NomenclaturaOperacion.codigoPedido(entrega.getIdPedido())).distinct().toList();
        Map<String, Object> detalle = new LinkedHashMap<>();
        detalle.put("unidad", codigo);
        detalle.put("tipo", averia.getTipo().getNumero());
        detalle.put("ubicacion", RecorridoCamino.coordenada(aplicada.ubicacion()));
        detalle.put("conservaCarga", aplicada.conservaCarga());
        detalle.put("pedidosLiberados", pedidos);
        detalle.put("unidadesReceptoras", aplicada.trasbordos().stream()
                .map(trasbordo -> codigosFlota.codigo(trasbordo.receptora().getVehiculo())).toList());
        detalle.put("pedidosRespaldados", aplicada.entregasRespaldadas().stream()
                .map(entrega -> NomenclaturaOperacion.codigoPedido(entrega.getIdPedido())).distinct().toList());
        detalle.put("unidadesRespaldo", aplicada.respaldos().stream()
                .map(respaldo -> codigosFlota.codigo(respaldo.getVehiculo())).toList());
        detalle.put("reincorporacionMs", lineaTiempo.aMilisegundos(aplicada.disponibleEn()));
        Long trasladoMs = null;
        if (aplicada.trasladoEn() != AveriaAplicada.SIN_TRASLADO) {
            trasladoMs = lineaTiempo.aMilisegundos(aplicada.trasladoEn());
            detalle.put("trasladoCentralMs", trasladoMs);
        }
        averiasEnCurso.put(aplicada.vehiculo().getId(), new AveriaEnCurso(averia.getTipo().getNumero(),
                lineaTiempo.aMilisegundos(averia.getInstante()), lineaTiempo.aMilisegundos(aplicada.disponibleEn()),
                trasladoMs));
        String liberados = pedidos.isEmpty() ? "" : ": " + pedidos.size() + " pedidos vuelven a planificarse";
        evento("UNIDAD_AVERIADA", "Unidad " + codigo + " averiada (tipo " + averia.getTipo().getNumero() + ")"
                + liberados, lineaTiempo.aMilisegundos(averia.getInstante()), detalle);
        aplicada.trasbordos().forEach(trasbordo -> difundirTrasbordo(codigo, averia, trasbordo));
    }

    /**
     * Difunde el desvio de una unidad en ruta: el pedido urgente que atiende con su carga a bordo, cuando llega,
     * desde donde se desvia y que pedidos cede, que vuelven a planificarse.
     */
    private void difundirDesvio(Desvio desvio) {
        UnidadEnTransito recorrido = desvio.recorrido();
        String unidad = codigosFlota.codigo(recorrido.getVehiculo());
        String pedido = NomenclaturaOperacion.codigoPedido(desvio.tomada().getIdPedido());
        List<String> cedidos = desvio.cedidas().stream()
                .map(entrega -> NomenclaturaOperacion.codigoPedido(entrega.getIdPedido())).distinct().toList();
        Map<String, Object> detalle = new LinkedHashMap<>();
        detalle.put("unidad", unidad);
        detalle.put("codigoPedido", pedido);
        detalle.put("paquetes", desvio.tomada().getCantidad());
        detalle.put("ubicacion", RecorridoCamino.coordenada(recorrido.ubicacionEn(desvio.instante())));
        detalle.put("llegadaMs", lineaTiempo.aMilisegundos(
                recorrido.llegadasPorEntrega().get(desvio.tomada())));
        detalle.put("pedidosCedidos", cedidos);
        String cesion = cedidos.isEmpty() ? "" : "; cede " + cedidos.size() + " pedidos, que vuelven a planificarse";
        evento("DESVIO", "Unidad " + unidad + " se desvía al pedido urgente " + pedido + " con "
                + desvio.tomada().getCantidad() + " paquetes a bordo" + cesion,
                lineaTiempo.aMilisegundos(desvio.instante()), detalle);
    }

    /**
     * Difunde un trasvase decidido ante una averia: que unidad en ruta recoge que pedidos, donde y a que
     * hora llega al punto.
     */
    private void difundirTrasbordo(String codigoAveriada, Averia averia, Trasbordo trasbordo) {
        String receptora = codigosFlota.codigo(trasbordo.receptora().getVehiculo());
        List<String> pedidos = trasbordo.entregas().stream()
                .map(entrega -> NomenclaturaOperacion.codigoPedido(entrega.getIdPedido())).distinct().toList();
        Map<String, Object> detalle = new LinkedHashMap<>();
        detalle.put("unidadAveriada", codigoAveriada);
        detalle.put("unidadReceptora", receptora);
        detalle.put("pedidos", pedidos);
        detalle.put("ubicacion", RecorridoCamino.coordenada(trasbordo.punto()));
        detalle.put("recojoMs", lineaTiempo.aMilisegundos(trasbordo.getRecojo()));
        evento("TRASBORDO", "Unidad " + receptora + " se desvía y recoge " + pedidos.size() + " pedidos de "
                + codigoAveriada, lineaTiempo.aMilisegundos(averia.getInstante()), detalle);
    }

    /**
     * Datos del colapso para el diagnostico del visualizador: pedido que falla, causa, instante del colapso y,
     * si el pedido salio en una unidad, su llegada estimada y la unidad.
     */
    private Map<String, Object> detalleColapso(ColapsoLogistico colapso, String codigoPedido) {
        Map<String, Object> detalle = new LinkedHashMap<>();
        detalle.put("codigoPedido", codigoPedido);
        detalle.put("causa", colapso.getCausa().name());
        detalle.put("instanteColapsoMs", lineaTiempo.aMilisegundos(colapso.getInstante()));
        detalle.put("horaLimiteMs", lineaTiempo.aMilisegundos(colapso.getHoraLimite()));
        colapso.getVehiculo().ifPresent(vehiculo -> {
            detalle.put("llegadaEstimadaMs", lineaTiempo.aMilisegundos(colapso.getLlegadaEstimada()));
            detalle.put("retrasoMinutos", colapso.getLlegadaEstimada() - colapso.getHoraLimite());
            detalle.put("unidad", codigosFlota.codigo(vehiculo));
        });
        return detalle;
    }

    private void terminar(EstadoEjecucion estadoFinal) {
        reloj.pausar();
        cambiarEstado(estadoFinal);
        evento("EJECUCION_FINALIZADA", "Ejecución " + estadoFinal.name().toLowerCase(),
                lineaTiempo.aMilisegundos(minutoVisible()), Map.of("estado", estadoFinal.name()));
        guardar(relojPared.instant());
        ejecutor.shutdown();
    }

    private void cambiarEstado(EstadoEjecucion nuevo) {
        estado = nuevo;
        guardar(null);
        difundirEstado();
    }

    private void difundirEstado() {
        double minuto = minutoVisible();
        ContextoInstantanea contexto = new ContextoInstantanea(configuracion.id(),
                configuracion.tipoEscenario().name(), estado.name(), pasoSc++, minutoInicial, minuto, lineaTiempo,
                ZonedDateTime.now(relojPared), reloj.getInicioReal(), reloj.getFactorAceleracion(), codigosFlota,
                seguimiento.pedidosActivos(minuto), seguimiento.entregadosRecientes(minuto),
                seguimiento.indicadores(simulacion, minuto),
                Map.copyOf(averiasEnCurso), configuracion.rangosSemaforo());
        ultimaInstantanea = difusion.difundirEstado(contexto, simulacion);
    }

    private void evento(String tipo, String mensaje, long instanteMs, Map<String, Object> detalle) {
        historialEventos.agregar(difusion.difundirEvento(configuracion.id(), tipo, mensaje, instanteMs, detalle));
    }

    /** Guarda el resultado parcial si paso el intervalo desde el ultimo guardado. */
    private void guardarSiCorresponde() {
        if (!Duration.between(ultimoGuardado, relojPared.instant()).minus(INTERVALO_GUARDADO).isNegative()) {
            guardar(null);
        }
    }

    /**
     * Guarda la fila de la ejecucion con su resultado; en el dia a dia suma lo operado antes de un reinicio.
     */
    private void guardar(Instant finalizadaEn) {
        ResultadoSimulacion resultado = simulacion.getResultado();
        ComposicionFlota flota = configuracion.flota();
        ColapsoRegistrado colapso = MetricasEjecucion.colapso(resultado, lineaTiempo, codigosFlota);
        RangosSemaforo rangos = configuracion.rangosSemaforo() != null ? configuracion.rangosSemaforo()
                : new RangosSemaforo(new RangosSemaforo.CortesPorDebajo(0.10, 0.30),
                        new RangosSemaforo.CortesPorDebajo(0.15, 0.35),
                        RangosSemaforo.OCUPACION_UNIDAD_POR_DEFECTO,
                        RangosSemaforo.OCUPACION_ALMACEN_POR_DEFECTO);
        persistencia.repositorio().guardar(new RegistroEjecucion(configuracion.idRegistro(), configuracion.nombre(),
                configuracion.tipoEscenario(), estado, configuracion.algoritmo().name(), configuracion.fechaInicio(),
                configuracion.horaInicio(), configuracion.dias(), reloj.getFactorAceleracion(),
                configuracion.creadaEn(), finalizadaEn, flota.autos(), flota.motos(), flota.bicicletas(),
                persistencia.resultadoPrevio().sumar(MetricasEjecucion.de(simulacion, seguimiento)),
                colapso, persistencia.origenDatos(),
                persistencia.semilla(), persistencia.parametros(), lineaTiempo.aFecha(minutoVisible()).toInstant(),
                MetricasEjecucion.almacenes(simulacion, rangos), seguimiento.pedidosTardios(10, colapso)));
        ultimoGuardado = relojPared.instant();
    }

    /**
     * Minuto que se muestra: el del reloj, sin pasar el horizonte.
     */
    private double minutoVisible() {
        return Math.min(reloj.minutoActual(), horizonte);
    }

    /**
     * Ejecuta una tarea en el hilo del motor y espera su resultado. Si el motor ya termino, su estado
     * no cambia mas y la tarea se ejecuta en el hilo que llama.
     */
    private <T> T enHiloMotor(Supplier<T> tarea) {
        if (ejecutor.isShutdown()) {
            return tarea.get();
        }
        Future<T> futuro = ejecutor.submit(tarea::get);
        try {
            return futuro.get(ESPERA_MAXIMA_SEGUNDOS, TimeUnit.SECONDS);
        } catch (ExecutionException excepcion) {
            if (excepcion.getCause() instanceof RuntimeException causa) {
                throw causa;
            }
            throw new IllegalStateException("Fallo una tarea del motor " + configuracion.id(), excepcion.getCause());
        } catch (InterruptedException excepcion) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Se interrumpio la espera del motor " + configuracion.id(), excepcion);
        } catch (TimeoutException excepcion) {
            throw new IllegalStateException("El motor " + configuracion.id() + " no respondio a tiempo", excepcion);
        }
    }

    /**
     * @return fecha y hora del minuto cero de la linea de tiempo de la ejecucion
     */
    public ZonedDateTime getMinutoCero() {
        return lineaTiempo.getMinutoCero();
    }

    public ConfiguracionMotor getConfiguracion() {
        return configuracion;
    }

    public EstadoEjecucion getEstado() {
        return estado;
    }

    /**
     * @return ultima instantanea difundida; nunca nula despues de {@link #preparar()}
     */
    public MensajeEstadoEjecucion getUltimaInstantanea() {
        return ultimaInstantanea;
    }

    /**
     * @return eventos ya difundidos, el mas reciente primero; acotados a {@link HistorialEventos#CAPACIDAD_POR_DEFECTO}
     */
    public List<MensajeEventoEjecucion> getEventosRecientes() {
        return historialEventos.recientes();
    }
}
