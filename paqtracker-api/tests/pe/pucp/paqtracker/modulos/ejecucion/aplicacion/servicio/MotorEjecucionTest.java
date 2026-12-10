package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteRangosSemaforo;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.TipoAveria;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.AveriaEnCurso;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.BloqueoEnMapa;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.Coordenada;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.UnidadEnMapa;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.CodigosFlota;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.ConstructorInstantanea;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.NomenclaturaOperacion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio.ServicioDifusion;
import pe.pucp.paqtracker.modulos.difusion.dominio.PuertoDifusion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.AveriaProgramada;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DetallePedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.EstimacionAveria;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.HitoPedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PlanEstable;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RutaPlanificada;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroBloqueos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudAveriaEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudBloqueoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudPedidoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.EstadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.SolicitudPreparacionSimulacion;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.servicio.FabricaAlgoritmo;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.servicio.ServicioPlanificacion;
import pe.pucp.paqtracker.modulos.planificacion.dominio.AlgoritmoPlanificacion;
import pe.pucp.paqtracker.simulacion.SimulacionEnCurso;
import pe.pucp.paqtracker.soporte.PropiedadesPrueba;
import pe.pucp.paqtracker.soporte.RelojControlable;
import pe.pucp.paqtracker.util.Malla;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas del motor de ejecucion con reloj controlable: el motor solo avanza cuando la prueba mueve
 * el reloj y pide un tick. Semilla fija.
 */
class MotorEjecucionTest {

    private static final ZoneId ZONA = ZoneId.of("America/Lima");
    private static final ZonedDateTime INICIO = ZonedDateTime.of(2026, 1, 1, 0, 0, 0, 0, ZONA);
    private static final double FACTOR = 60.0;
    private static final int SA = 30;
    private static final int HORIZONTE = 2 * 1440;
    private static final int PLAZO_REGULAR = 2160;
    /** Sc muy largo: el tick programado no corre durante la prueba; los ticks los pide la prueba. */
    private static final int SC_SIN_TICK_PROGRAMADO = 3600;

    private final RelojControlable pared = new RelojControlable(Instant.parse("2026-01-01T05:00:00Z"), ZONA);
    private final List<MensajeEventoEjecucion> eventos = new CopyOnWriteArrayList<>();
    private final Map<String, RegistroEjecucion> guardados = new ConcurrentHashMap<>();
    /** Simulacion del ultimo motor creado, para que una prueba le agregue datos. */
    private SimulacionEnCurso ultimaSimulacion;

    @Test
    void preparar_ejecucionNueva_quedaConfiguradaConTodaLaFlota() {
        MotorEjecucion motor = crearMotor(pedidos(), false);

        motor.preparar();

        MensajeEstadoEjecucion instantanea = motor.getUltimaInstantanea();
        assertEquals("CONFIGURADA", instantanea.estado());
        assertEquals(ComposicionFlota.porDefecto().total(), instantanea.unidades().size());
        assertEquals(3, instantanea.almacenes().size());
        assertEquals(EstadoEjecucion.CONFIGURADA, guardados.get("prueba").estado());
    }

    @Test
    void procesarTick_doceHorasSimuladas_planificaEntregaYDifundeEventos() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(12));
        motor.procesarTickAhora();

        MensajeEstadoEjecucion instantanea = motor.getUltimaInstantanea();
        assertEquals("EN_CURSO", instantanea.estado());
        assertTrue(hayEvento("NUEVO_PEDIDO"));
        assertTrue(hayEvento("PLAN_ACTUALIZADO"));
        assertTrue(hayEvento("PEDIDO_ENTREGADO"));
        assertTrue(instantanea.indicadores().pedidosEntregadosATiempo() > 0);
    }

    /** Rubrica c.1inf54.26-2, criterio general 10: el planificador corre por bloques, uno cada Sa simulado. */
    @Test
    void procesarTick_planificador_correPorBloquesAlineadosASa() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(12));
        motor.procesarTickAhora();

        long inicioMs = INICIO.toInstant().toEpochMilli();
        List<Long> planificaciones = eventos.stream().filter(evento -> evento.tipo().equals("PLAN_ACTUALIZADO"))
                .map(evento -> (evento.timestampSimuladoMs() - inicioMs) / 60_000).toList();
        assertFalse(planificaciones.isEmpty());
        planificaciones.forEach(minuto -> assertEquals(0, minuto % SA, "Planificación fuera de un salto Sa: minuto " + minuto));
        // Nunca dos planificaciones en el mismo bloque.
        assertEquals(planificaciones.size(), planificaciones.stream().distinct().count());
        // Cada planificacion informa su Ta.
        eventos.stream().filter(evento -> evento.tipo().equals("PLAN_ACTUALIZADO"))
                .forEach(evento -> assertNotNull(evento.detalle().get("tiempoComputoMs")));
    }

    /** El informe de la corrida grafica cada planificacion: un punto por PLAN_ACTUALIZADO, en orden. */
    @Test
    void consultarPlanificaciones_guardaUnPuntoPorPlanificacion() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(12));
        motor.procesarTickAhora();

        List<MensajeEventoEjecucion> planes = eventos.stream()
                .filter(evento -> evento.tipo().equals("PLAN_ACTUALIZADO")).toList();
        var puntos = motor.consultarPlanificaciones();
        assertEquals(planes.size(), puntos.size());
        for (int i = 0; i < puntos.size(); i++) {
            assertEquals(planes.get(i).timestampSimuladoMs(), puntos.get(i).instanteMs());
            assertEquals(planes.get(i).detalle().get("pedidosEnEspera"), puntos.get(i).pedidosEnEspera());
            assertEquals(planes.get(i).detalle().get("unidadesEnRuta"), puntos.get(i).unidadesEnRuta());
            assertTrue(puntos.get(i).tiempoComputoMs() >= 0);
        }
    }

    @Test
    void procesarTick_alcanzaElHorizonte_finalizaYGuardaElResultado() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofHours(1));
        motor.procesarTickAhora();

        assertEquals(EstadoEjecucion.FINALIZADA, motor.getEstado());
        assertNotNull(guardados.get("prueba").finalizadaEn());
        assertEquals(pedidos().size(), guardados.get("prueba").resultado().entregas());
        assertTrue(hayEvento("EJECUCION_FINALIZADA"));
        assertThrows(OperacionNoPermitidaException.class, motor::iniciar);
    }

    /**
     * Simulacion hasta el colapso: no termina en el horizonte de su primer tramo. Cerca del fin carga el tramo
     * siguiente y sigue; termina solo cuando ya no hay mas datos (o al colapsar).
     */
    @Test
    void procesarTick_sinHorizonteFijo_cargaElTramoSiguienteYTerminaCuandoNoHayMasDatos() {
        MotorEjecucion motor = crearMotor(pedidos(), true);
        SimulacionEnCurso simulacion = ultimaSimulacion;
        int[] llamadas = {0};
        Pedido delSegundoTramo = new Pedido(6, new Nodo(40, 20), 3, HORIZONTE + 60, PLAZO_REGULAR);
        motor.fijarAmpliador(horizonte -> {
            if (llamadas[0]++ > 0) {
                return Optional.empty();
            }
            simulacion.ampliar(List.of(delSegundoTramo), List.of(), List.of());
            return Optional.of(new AmpliadorHorizonte.Ampliacion(horizonte + HORIZONTE, List.of(delSegundoTramo)));
        });
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofHours(1));
        motor.procesarTickAhora();
        assertEquals(EstadoEjecucion.EN_CURSO, motor.getEstado());
        assertTrue(motor.consultarPedido(6).isPresent());

        pared.avanzar(Duration.ofHours(1));
        motor.procesarTickAhora();
        assertEquals(EstadoEjecucion.FINALIZADA, motor.getEstado());
        assertEquals(2, llamadas[0]);
        assertEquals(pedidos().size() + 1, guardados.get("prueba").resultado().entregas());
    }

    /** La velocidad cambia durante la corrida sin saltos: el reloj sigue desde donde estaba con el factor nuevo. */
    @Test
    void cambiarVelocidad_enCurso_elRelojSigueDesdeDondeEstabaConElFactorNuevo() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(10));
        motor.procesarTickAhora();

        motor.cambiarVelocidad(3 * FACTOR);
        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();

        long minutoSimulado = (motor.getUltimaInstantanea().relojSimuladoMs() - INICIO.toInstant().toEpochMilli())
                / 60_000;
        assertEquals(10 * FACTOR + 3 * FACTOR, minutoSimulado, 1.0);
        assertEquals(3 * FACTOR, motor.getUltimaInstantanea().factorAceleracion());
        assertEquals(3 * FACTOR, guardados.get("prueba").factorAceleracion());
        assertTrue(hayEvento("VELOCIDAD_CAMBIADA"));
    }

    @Test
    void cambiarVelocidad_diaADia_seRechaza() {
        MotorEjecucion motor = crearMotor(pedidos(), List.of(), ComposicionFlota.porDefecto(), false,
                TipoEscenario.DIA_A_DIA);
        motor.preparar();

        assertThrows(OperacionNoPermitidaException.class, () -> motor.cambiarVelocidad(600));
    }

    @Test
    void pausar_relojAvanzaEnPausa_noAvanzaLaSimulacion() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(2));
        motor.procesarTickAhora();
        long relojAntes = motor.getUltimaInstantanea().relojSimuladoMs();

        motor.pausar();
        pared.avanzar(Duration.ofMinutes(10));
        motor.procesarTickAhora();

        assertEquals(EstadoEjecucion.PAUSADA, motor.getEstado());
        assertEquals(relojAntes, motor.getUltimaInstantanea().relojSimuladoMs());
    }

    @Test
    void registrarPedido_ejecucionEnCurso_replanificaYLoDespachaDeInmediato() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(1));

        ResultadoRegistroPedido resultado = motor.registrarPedido(new SolicitudPedidoEnVivo(35, 20, 3, PLAZO_REGULAR));

        assertTrue(resultado.replanifico());
        assertEquals("EN_TRANSITO", resultado.pedido().estado());
        assertNotNull(resultado.pedido().unidad());
        assertEquals(1, resultado.unidadesDespachadas());
    }

    @Test
    void registrarPedido_enElMismoMinutoDelUltimoPaso_sePlanificaCuandoElRelojLlegaAlMinutoSiguiente() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();
        int minutoDelPaso = ultimaSimulacion.getUltimoInstante();

        ResultadoRegistroPedido resultado = motor.registrarPedido(new SolicitudPedidoEnVivo(35, 20, 3, PLAZO_REGULAR));

        assertFalse(resultado.replanifico());
        assertEquals(minutoDelPaso, ultimaSimulacion.getUltimoInstante(), "el nucleo no se adelanta al reloj");
        // Con FACTOR = 60, un segundo real es un minuto simulado.
        pared.avanzar(Duration.ofSeconds(1));
        motor.procesarTickAhora();
        assertEquals(minutoDelPaso + 1, ultimaSimulacion.getUltimoInstante());
        assertEquals("EN_TRANSITO", motor.consultarPedidos().get(0).estado());
    }

    /** Prueba OpeDiaDia: varios registradores a la vez no deben despachar unidades en un minuto aun no visible. */
    @Test
    void registrarPedido_variosEnElMismoMinuto_ningunaUnidadSaleDespuesDelReloj() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();
        int minutoDelPaso = ultimaSimulacion.getUltimoInstante();

        motor.registrarPedido(new SolicitudPedidoEnVivo(35, 20, 3, PLAZO_REGULAR));
        motor.registrarPedido(new SolicitudPedidoEnVivo(10, 40, 2, PLAZO_REGULAR));
        motor.registrarPedido(new SolicitudPedidoEnVivo(60, 5, 4, PLAZO_REGULAR));
        pared.avanzar(Duration.ofSeconds(1));
        motor.procesarTickAhora();

        int minutoVisible = minutoDelPaso + 1;
        assertEquals(minutoVisible, ultimaSimulacion.getUltimoInstante(), "los tres se planifican en un solo paso");
        assertTrue(ultimaSimulacion.getUnidadesEnTransito().stream()
                .allMatch(transito -> transito.getSalida() <= minutoVisible));
        assertTrue(motor.consultarPedidos().stream().allMatch(pedido -> "EN_TRANSITO".equals(pedido.estado())));
    }

    @Test
    void registrarPedidos_variosEnCurso_losPlanificaJuntosEnUnSoloPaso() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(1));

        ResultadoRegistroPedidos resultado = motor.registrarPedidos(List.of(
                new SolicitudPedidoEnVivo(35, 20, 3, PLAZO_REGULAR), new SolicitudPedidoEnVivo(10, 40, 2, 240),
                new SolicitudPedidoEnVivo(60, 5, 4, PLAZO_REGULAR)));

        assertTrue(resultado.replanifico());
        assertEquals(3, resultado.pedidos().size());
        assertTrue(resultado.pedidos().stream().allMatch(pedido -> "EN_TRANSITO".equals(pedido.estado())));
        assertEquals(1, eventos.stream().filter(evento -> "PLAN_ACTUALIZADO".equals(evento.tipo())).count());
        assertEquals(1, resultado.pedidos().stream().map(pedido -> pedido.registroMs()).distinct().count(),
                "todos entran en el mismo minuto del reloj");
    }

    @Test
    void registrarBloqueos_diaADiaConUnidadEnRuta_laRetrazaYDifundeElBloqueo() {
        MotorEjecucion motor = crearMotor(List.of(), List.of(), ComposicionFlota.porDefecto(), false,
                TipoEscenario.DIA_A_DIA);
        motor.preparar();
        motor.iniciar();
        motor.registrarPedido(new SolicitudPedidoEnVivo(62, 48, 3, PLAZO_REGULAR));

        // Fila 30 cerrada salvo la ultima columna: el camino mas corto al noreste la cruza.
        ResultadoRegistroBloqueos resultado = motor.registrarBloqueos(
                List.of(new SolicitudBloqueoEnVivo(0, 2000, "0,30,68,30")));

        assertEquals(1, resultado.rutasRecalculadas());
        assertEquals(YearMonth.of(2026, 1), resultado.mes());
        assertTrue(hayEvento("BLOQUEO_REGISTRADO"));
        assertTrue(hayEvento("RUTA_RECALCULADA"));
        assertEquals(1, motor.getUltimaInstantanea().bloqueos().size());
    }

    @Test
    void registrarBloqueos_simulacion_lanzaOperacionNoPermitida() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();

        assertThrows(OperacionNoPermitidaException.class, () -> motor.registrarBloqueos(
                List.of(new SolicitudBloqueoEnVivo(0, 2000, "0,30,68,30"))));
    }

    @Test
    void registrarBloqueos_unoInvalido_noRegistraNinguno() {
        MotorEjecucion motor = crearMotor(List.of(), List.of(), ComposicionFlota.porDefecto(), false,
                TipoEscenario.DIA_A_DIA);
        motor.preparar();
        motor.iniciar();

        assertThrows(SolicitudInvalidaException.class, () -> motor.registrarBloqueos(List.of(
                new SolicitudBloqueoEnVivo(0, 2000, "0,30,68,30"), new SolicitudBloqueoEnVivo(0, 2000, "1,1,5,5"))));
        assertTrue(ultimaSimulacion.getBloqueos().isEmpty());
    }

    @Test
    void registrarBloqueos_vigenciaYaTerminada_lanzaSolicitudInvalida() {
        MotorEjecucion motor = crearMotor(List.of(), List.of(), ComposicionFlota.porDefecto(), false,
                TipoEscenario.DIA_A_DIA);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(10));

        assertThrows(SolicitudInvalidaException.class, () -> motor.registrarBloqueos(
                List.of(new SolicitudBloqueoEnVivo(0, 1, "0,30,68,30"))));
    }

    @Test
    void procesarTick_pedidoImposibleConDetencion_quedaColapsada() {
        // Plazo de un minuto a 40 km del central: ninguna unidad puede llegar a tiempo.
        MotorEjecucion motor = crearMotor(List.of(new Pedido(1, new Nodo(67, 14), 2, 0, 1)), true);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();

        assertEquals(EstadoEjecucion.COLAPSADA, motor.getEstado());
        assertTrue(hayEvento("ALERTA_COLAPSO"));
        assertNotNull(guardados.get("prueba").colapso());
        assertNotNull(guardados.get("prueba").colapso().fecha());
        assertNotNull(guardados.get("prueba").colapso().causa());
        assertNotNull(guardados.get("prueba").colapso().pedido());
    }

    /** Rubrica 91.EvaSw G08: reporte de la ultima planificacion estable al terminar la simulacion. */
    @Test
    void consultarPlanEstable_trasPlanificar_copiaLasRutasVigentesConSusParadasPendientes() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        assertTrue(motor.consultarPlanEstable().isEmpty());
        motor.iniciar();

        pared.avanzar(Duration.ofSeconds(30));
        motor.procesarTickAhora();

        PlanEstable plan = motor.consultarPlanEstable().orElseThrow();
        assertEquals("GA", plan.algoritmo());
        assertEquals("SIMULACION_PERIODO", plan.tipoEscenario());
        assertNull(plan.colapso());
        assertFalse(plan.rutas().isEmpty());
        for (RutaPlanificada ruta : plan.rutas()) {
            assertFalse(ruta.paradas().isEmpty());
            assertTrue(ruta.carga() <= ruta.capacidad());
            assertEquals(ruta.carga(), ruta.paradas().stream().mapToInt(RutaPlanificada.ParadaPlanificada::cantidad)
                    .sum());
            assertTrue(ruta.paradas().stream().allMatch(parada -> parada.llegadaMs() > plan.instanteMs()));
            assertTrue(ruta.regresoMs() >= ruta.salidaMs());
        }
    }

    /** Rubrica 91.EvaSw G10: en el colapso, el reporte usa el plan anterior y nombra el pedido que lo causo. */
    @Test
    void consultarPlanEstable_trasElColapso_conservaElPlanAnteriorYTraeElPedidoQueColapso() {
        // El pedido 1 se planifica en el minuto 0; el 2 entra en el 60 con un plazo imposible.
        MotorEjecucion motor = crearMotor(List.of(new Pedido(1, new Nodo(30, 18), 3, 0, PLAZO_REGULAR),
                new Pedido(2, new Nodo(67, 14), 2, 60, 1)), true);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(2));
        motor.procesarTickAhora();

        assertEquals(EstadoEjecucion.COLAPSADA, motor.getEstado());
        PlanEstable plan = motor.consultarPlanEstable().orElseThrow();
        assertNotNull(plan.colapso());
        assertEquals(NomenclaturaOperacion.codigoPedido(2), plan.colapso().pedido());
        assertTrue(plan.instanteMs() < plan.colapso().instanteMs());
    }

    @Test
    void procesarTick_pedidoImposibleConDetencion_alertaTraeElPedidoQueColapsa() {
        MotorEjecucion motor = crearMotor(List.of(new Pedido(1, new Nodo(67, 14), 2, 0, 1)), true);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();

        Map<String, Object> detalle = eventos.stream().filter(evento -> evento.tipo().equals("ALERTA_COLAPSO"))
                .findFirst().orElseThrow().detalle();
        assertEquals(NomenclaturaOperacion.codigoPedido(1), detalle.get("codigoPedido"));
        assertEquals("ENTREGA_TARDIA", detalle.get("causa"));
        assertTrue((int) detalle.get("retrasoMinutos") > 0);
        assertNotNull(detalle.get("unidad"));
    }

    @Test
    void procesarTick_bloqueoQueEmpiezaYTermina_difundeInicioLevantamientoYPolilinea() {
        Bloqueo bloqueo = new Bloqueo(60, 120, Malla.nodosDeTramo(25, 45, 45, 45),
                List.of(new Nodo(25, 45), new Nodo(45, 45)));
        MotorEjecucion motor = crearMotor(pedidos(), List.of(bloqueo), ComposicionFlota.porDefecto(), false);
        motor.preparar();
        motor.iniciar();

        pared.avanzar(Duration.ofSeconds(90));
        motor.procesarTickAhora();
        List<BloqueoEnMapa> vigentes = motor.getUltimaInstantanea().bloqueos();
        pared.avanzar(Duration.ofMinutes(1));
        motor.procesarTickAhora();

        assertTrue(hayEvento("BLOQUEO_INICIADO"));
        assertTrue(hayEvento("BLOQUEO_LEVANTADO"));
        assertEquals(1, vigentes.size());
        assertEquals(List.of(new Coordenada(25, 45), new Coordenada(45, 45)), vigentes.get(0).puntos());
        assertTrue(motor.getUltimaInstantanea().bloqueos().isEmpty());
    }

    @Test
    void procesarTick_bloqueoQueEmpiezaPronto_viajaEnLaInstantaneaAntesDeEmpezar() {
        Bloqueo bloqueo = new Bloqueo(20, 40, Malla.nodosDeTramo(25, 45, 45, 45),
                List.of(new Nodo(25, 45), new Nodo(45, 45)));
        MotorEjecucion motor = crearMotor(pedidos(), List.of(bloqueo), ComposicionFlota.porDefecto(), false);
        motor.preparar();
        motor.iniciar();

        // Con k = 60, 5 s reales son 5 minutos simulados: faltan 15 para que empiece el bloqueo.
        pared.avanzar(Duration.ofSeconds(5));
        motor.procesarTickAhora();

        assertEquals(1, motor.getUltimaInstantanea().bloqueos().size());
        assertFalse(hayEvento("BLOQUEO_INICIADO"));
    }

    @Test
    void procesarTick_dosMinutosReales_informaInicioYTiemposTranscurridos() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        Instant inicio = pared.instant();
        motor.iniciar();

        pared.avanzar(Duration.ofMinutes(2));
        motor.procesarTickAhora();

        MensajeEstadoEjecucion instantanea = motor.getUltimaInstantanea();
        assertEquals(inicio.toEpochMilli(), instantanea.relojRealInicioMs());
        assertEquals(Duration.ofMinutes(2).toMillis(), instantanea.tiempoRealTranscurridoMs());
        assertEquals(Duration.ofHours(2).toMillis(), instantanea.tiempoSimuladoTranscurridoMs());
    }

    @Test
    void preparar_flotaDeDosPorTipo_difundeSeisUnidadesConCodigosPorTipo() {
        MotorEjecucion motor = crearMotor(pedidos(), List.of(), new ComposicionFlota(2, 2, 2), false);

        motor.preparar();

        assertEquals(List.of("A-01", "A-02", "M-01", "M-02", "B-01", "B-02"),
                motor.getUltimaInstantanea().unidades().stream().map(UnidadEnMapa::codigo).toList());
        assertEquals(2, guardados.get("prueba").motos());
    }

    @Test
    void consultarPedido_pedidoEntregado_traeSuTrazabilidadCompleta() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofMinutes(12));
        motor.procesarTickAhora();

        DetallePedido detalle = motor.consultarPedido(1).orElseThrow();

        assertEquals("ENTREGADO", detalle.pedido().estado());
        assertEquals("Registrado", detalle.hitos().get(0).titulo());
        assertTrue(detalle.hitos().stream().anyMatch(hito -> hito.titulo().equals("Despachado")));
        assertTrue(detalle.hitos().get(detalle.hitos().size() - 1).titulo().startsWith("Entregado"));
        assertTrue(motor.consultarPedido(999).isEmpty());
    }

    @Test
    void programarAveria_ahoraConLaEjecucionEnCurso_laAplicaDeInmediatoSinEsperarAlSiguienteTick() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(70));
        motor.procesarTickAhora();

        AveriaProgramada programada = motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2));

        assertTrue(programada.aplicada());
        assertEquals("A-01", programada.codigoUnidad());
        assertEquals(2, programada.tipo());
        assertEquals(INICIO.plusMinutes(70).toInstant().toEpochMilli(), programada.instanteMs());
        assertEquals(INICIO.plusMinutes(70 + 240).toInstant().toEpochMilli(), programada.trasladoCentralMs());
        assertEquals("AVERIADA", unidad(motor, "A-01").estado());
        assertTrue(hayEvento("UNIDAD_AVERIADA"));
        assertEquals(1, motor.getUltimaInstantanea().indicadores().unidadesAveriadas());
        Map<String, Object> detalle = detalleDe("UNIDAD_AVERIADA");
        assertEquals("A-01", detalle.get("unidad"));
        assertEquals(2, detalle.get("tipo"));
        assertEquals(false, detalle.get("conservaCarga"));
    }

    @Test
    void programarAveria_tipo2EnRutaConCarga_reparaLaCargaSinReplanificarLaColaEnElMismoTick() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(5));
        motor.procesarTickAhora();
        UnidadEnMapa cargada = unidadConCarga(motor);

        motor.programarAveria(new SolicitudAveriaEnVivo(cargada.codigo(), TipoAveria.TIPO_2));
        motor.procesarTickAhora();

        List<String> tipos = eventos.stream().map(MensajeEventoEjecucion::tipo).toList();
        int indiceAveria = tipos.indexOf("UNIDAD_AVERIADA");
        assertFalse(tipos.subList(indiceAveria, tipos.size()).contains("PLAN_ACTUALIZADO"));
        Map<String, Object> detalleAveria = detalleDe("UNIDAD_AVERIADA");
        int reparados = ((List<?>) detalleAveria.get("pedidosRespaldados")).size()
                + ((List<?>) detalleAveria.get("unidadesReceptoras")).size()
                + ((List<?>) detalleAveria.get("pedidosLiberados")).size();
        assertTrue(reparados > 0);
        UnidadEnMapa averiada = unidad(motor, cargada.codigo());
        assertEquals("AVERIADA", averiada.estado());
        assertEquals(0, averiada.cargaActual());
        assertEquals(detalleDe("UNIDAD_AVERIADA").get("ubicacion"), averiada.ubicacionActual());
        assertNotEquals(new Coordenada(27, 14), averiada.ubicacionActual());
    }

    @Test
    void programarAveria_tipo1EnRutaConCarga_quedaDetenidaConSuCargaYSeReincorpora() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(5));
        motor.procesarTickAhora();
        UnidadEnMapa cargada = unidadConCarga(motor);

        motor.programarAveria(new SolicitudAveriaEnVivo(cargada.codigo(), TipoAveria.TIPO_1));
        motor.procesarTickAhora();

        UnidadEnMapa detenida = unidad(motor, cargada.codigo());
        assertEquals("AVERIADA", detenida.estado());
        assertEquals(cargada.cargaActual(), detenida.cargaActual());
        assertEquals("AVERIA", detenida.tramoEnCurso().tipo());
        assertEquals(true, detalleDe("UNIDAD_AVERIADA").get("conservaCarga"));

        // Se reincorpora a los 125 minutos simulados: hace falta un paso Sa posterior.
        pared.avanzar(Duration.ofMinutes(3));
        motor.procesarTickAhora();

        assertTrue(hayEvento("UNIDAD_REINCORPORADA"));
        assertNotEquals("AVERIADA", unidad(motor, cargada.codigo()).estado());
    }

    @Test
    void programarAveria_tipo1ConUnPedidoUrgenteYSinReceptoraEnRuta_saleUnRespaldoYLoDifunde() {
        MotorEjecucion motor = crearMotor(List.of(new Pedido(1, new Nodo(30, 18), 3, 0, 60)), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(5));
        motor.procesarTickAhora();
        UnidadEnMapa cargada = unidadConCarga(motor);

        motor.programarAveria(new SolicitudAveriaEnVivo(cargada.codigo(), TipoAveria.TIPO_1));
        motor.procesarTickAhora();

        Map<String, Object> averia = detalleDe("UNIDAD_AVERIADA");
        assertEquals(false, averia.get("conservaCarga"));
        assertEquals(List.of(NomenclaturaOperacion.codigoPedido(1)), averia.get("pedidosRespaldados"));
        List<?> respaldos = (List<?>) averia.get("unidadesRespaldo");
        assertEquals(1, respaldos.size());
        String respaldo = (String) respaldos.get(0);
        assertNotEquals(cargada.codigo(), respaldo);
        assertFalse(hayEvento("TRASBORDO"));
        assertEquals("VIAJE_A_ENTREGA", unidad(motor, respaldo).tramoEnCurso().tipo());
        DetallePedido pedido = motor.consultarPedido(1).orElseThrow();
        assertEquals(respaldo, pedido.pedido().unidad());
        assertEquals(List.of("Respaldo por avería", "Despachado"), pedido.hitos().subList(pedido.hitos().size() - 2,
                pedido.hitos().size()).stream().map(HitoPedido::titulo).toList());
    }

    @Test
    void programarAveria_ejecucionPausada_seAplicaAlReanudar() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(70));
        motor.procesarTickAhora();
        motor.pausar();

        motor.programarAveria(new SolicitudAveriaEnVivo("M-01", TipoAveria.TIPO_3));
        motor.procesarTickAhora();
        assertFalse(hayEvento("UNIDAD_AVERIADA"));

        motor.iniciar();
        motor.procesarTickAhora();
        assertEquals("AVERIADA", unidad(motor, "M-01").estado());
    }

    @Test
    void programarAveria_ejecucionSinIniciar_lanzaOperacionNoPermitida() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();

        assertThrows(OperacionNoPermitidaException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_1)));
    }

    @Test
    void programarAveria_ejecucionTerminada_lanzaOperacionNoPermitida() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        motor.detener();

        assertThrows(OperacionNoPermitidaException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_1)));
    }

    @Test
    void programarAveria_simulacionHastaElColapso_lanzaOperacionNoPermitida() {
        MotorEjecucion motor = crearMotor(List.of(), List.of(), ComposicionFlota.porDefecto(), false,
                TipoEscenario.COLAPSO_LOGISTICO);
        motor.preparar();
        motor.iniciar();

        assertThrows(OperacionNoPermitidaException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_1)));
    }

    @Test
    void programarAveria_unidadQueNoEsDeLaFlota_lanzaRecursoNoEncontrado() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();

        assertThrows(RecursoNoEncontradoException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("Z-99", TipoAveria.TIPO_1)));
    }

    @Test
    void programarAveria_unidadYaAveriadaOConAveriaEncolada_lanzaOperacionNoPermitida() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        motor.programarAveria(new SolicitudAveriaEnVivo("B-01", TipoAveria.TIPO_2));

        assertThrows(OperacionNoPermitidaException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("B-01", TipoAveria.TIPO_1)));
        pared.avanzar(Duration.ofSeconds(10));
        motor.procesarTickAhora();
        assertThrows(OperacionNoPermitidaException.class,
                () -> motor.programarAveria(new SolicitudAveriaEnVivo("B-01", TipoAveria.TIPO_1)));
    }

    @Test
    void estimarAverias_ejecucionEnCurso_devuelveLosTresTiposSinRegistrarNada() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();

        List<EstimacionAveria> estimaciones = motor.estimarAverias();

        assertEquals(List.of(1, 2, 3), estimaciones.stream().map(EstimacionAveria::tipo).toList());
        EstimacionAveria tipo1 = estimaciones.get(0);
        assertEquals(Duration.ofHours(2).toMillis(), tipo1.reincorporacionMs() - tipo1.instanteMs());
        assertNull(tipo1.trasladoCentralMs());
        assertNotNull(estimaciones.get(1).trasladoCentralMs());
        assertTrue(estimaciones.get(2).reincorporacionMs() - estimaciones.get(2).instanteMs() >= Duration.ofDays(2).toMillis());
        // No registró nada: la unidad sigue admitiendo una avería.
        motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_1));
    }

    @Test
    void estimarAverias_coincideConLoQueDevuelveElRegistro() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(70));
        motor.procesarTickAhora();
        EstimacionAveria estimada = motor.estimarAverias().get(1);

        AveriaProgramada programada = motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2));

        assertEquals(estimada.instanteMs(), programada.instanteMs());
        assertEquals(estimada.reincorporacionMs(), programada.reincorporacionMs());
        assertEquals(estimada.trasladoCentralMs(), programada.trasladoCentralMs());
    }

    @Test
    void programarAveria_ahoraTrasReplanificarEnElMismoMinuto_tambienSeAplicaDeInmediato() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(70));
        motor.procesarTickAhora();
        // El pedido corre un paso en este minuto: la avería ya no puede caer en el mismo, sino en el siguiente.
        motor.registrarPedido(new SolicitudPedidoEnVivo(35, 20, 3, PLAZO_REGULAR));

        motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2));

        assertEquals("AVERIADA", unidad(motor, "A-01").estado());
        assertEquals(1, motor.getUltimaInstantanea().indicadores().unidadesAveriadas());
    }

    @Test
    void programarAveria_ahoraConLaEjecucionEnCurso_replanificaLaColaAlMinutoSiguienteSinEsperarAlSa() {
        MotorEjecucion motor = crearMotor(pedidos(), false);
        motor.preparar();
        motor.iniciar();
        // El pedido 3 entra en el minuto 45 y esperaria al Sa del minuto 60 para planificarse.
        pared.avanzar(Duration.ofSeconds(46));
        motor.procesarTickAhora();
        int antes = eventos.size();

        motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2));
        assertFalse(eventos.subList(antes, eventos.size()).stream().anyMatch(e -> e.tipo().equals("PLAN_ACTUALIZADO")),
                "el paso de la averia no planifica");
        // Un minuto simulado despues corre el paso con planificacion que dejo agendada la averia.
        pared.avanzar(Duration.ofSeconds(2));
        motor.procesarTickAhora();

        assertTrue(eventos.subList(antes, eventos.size()).stream().anyMatch(e -> e.tipo().equals("PLAN_ACTUALIZADO")),
                "la cola se replanifica un minuto despues de la averia, antes del siguiente Sa");
    }

    @Test
    void programarAveria_instanteFuturo_esperaEnLaAgendaYSeAplicaAlLlegar() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        pared.avanzar(Duration.ofSeconds(70));
        motor.procesarTickAhora();

        AveriaProgramada programada = motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2,
                INICIO.plusMinutes(75).toInstant().toEpochMilli()));

        assertFalse(programada.aplicada());
        assertEquals("DISPONIBLE_EN_ALMACEN", unidad(motor, "A-01").estado());
        assertFalse(hayEvento("UNIDAD_AVERIADA"));
        pared.avanzar(Duration.ofSeconds(6));
        motor.procesarTickAhora();
        assertEquals("AVERIADA", unidad(motor, "A-01").estado());
    }

    @Test
    void cancelarAveria_averiaProgramada_laRetiraYLaUnidadAdmiteOtra() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_3,
                INICIO.plusMinutes(120).toInstant().toEpochMilli()));

        motor.cancelarAveria("A-01");
        pared.avanzar(Duration.ofSeconds(10));
        motor.procesarTickAhora();

        assertEquals("DISPONIBLE_EN_ALMACEN", unidad(motor, "A-01").estado());
        assertFalse(hayEvento("UNIDAD_AVERIADA"));
        assertThrows(OperacionNoPermitidaException.class, () -> motor.cancelarAveria("A-01"));
        motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_1));
    }

    @Test
    void cancelarAveria_yaAplicada_lanzaOperacionNoPermitidaYLaInstantaneaLaMuestra() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();
        AveriaProgramada programada = motor.programarAveria(new SolicitudAveriaEnVivo("A-01", TipoAveria.TIPO_2));
        pared.avanzar(Duration.ofSeconds(10));
        motor.procesarTickAhora();

        OperacionNoPermitidaException rechazo = assertThrows(OperacionNoPermitidaException.class,
                () -> motor.cancelarAveria("A-01"));

        assertTrue(rechazo.getMessage().contains("ya se aplico"));
        AveriaEnCurso averia = unidad(motor, "A-01").averia();
        assertNotNull(averia);
        assertEquals(2, averia.tipo());
        assertEquals(programada.instanteMs(), averia.desdeMs());
        assertEquals(programada.reincorporacionMs(), averia.reincorporacionMs());
        assertEquals(programada.trasladoCentralMs(), averia.trasladoCentralMs());
        assertNull(unidad(motor, "A-02").averia(), "solo la unidad averiada lleva avería");
    }

    @Test
    void cancelarAveria_unidadQueNoEsDeLaFlota_lanzaRecursoNoEncontrado() {
        MotorEjecucion motor = crearMotor(List.of(), false);
        motor.preparar();
        motor.iniciar();

        assertThrows(RecursoNoEncontradoException.class, () -> motor.cancelarAveria("Z-99"));
    }

    private boolean hayEvento(String tipo) {
        return eventos.stream().anyMatch(evento -> evento.tipo().equals(tipo));
    }

    private Map<String, Object> detalleDe(String tipo) {
        return eventos.stream().filter(evento -> evento.tipo().equals(tipo)).findFirst().orElseThrow().detalle();
    }

    private static UnidadEnMapa unidad(MotorEjecucion motor, String codigo) {
        return motor.getUltimaInstantanea().unidades().stream().filter(unidad -> unidad.codigo().equals(codigo))
                .findFirst().orElseThrow();
    }

    private static UnidadEnMapa unidadConCarga(MotorEjecucion motor) {
        return motor.getUltimaInstantanea().unidades().stream().filter(unidad -> unidad.cargaActual() > 0)
                .findFirst().orElseThrow();
    }

    private MotorEjecucion crearMotor(List<Pedido> pedidos, boolean detenerEnColapso) {
        return crearMotor(pedidos, List.of(), ComposicionFlota.porDefecto(), detenerEnColapso);
    }

    private MotorEjecucion crearMotor(List<Pedido> pedidos, List<Bloqueo> bloqueos, ComposicionFlota flota,
                                      boolean detenerEnColapso) {
        return crearMotor(pedidos, bloqueos, flota, detenerEnColapso, TipoEscenario.SIMULACION_PERIODO);
    }

    private MotorEjecucion crearMotor(List<Pedido> pedidos, List<Bloqueo> bloqueos, ComposicionFlota flota,
                                      boolean detenerEnColapso, TipoEscenario tipoEscenario) {
        FuenteRangosSemaforo semaforo = PropiedadesPrueba.rangosSemaforo();
        LineaTiempo lineaTiempo = new LineaTiempo(INICIO);
        SimulacionEnCurso simulacion = new ServicioPlanificacion(new FabricaAlgoritmo()).prepararSimulacion(
                new SolicitudPreparacionSimulacion(pedidos, bloqueos, AlgoritmoPlanificacion.GA, 1L, SA,
                        detenerEnColapso, flota));
        ultimaSimulacion = simulacion;
        SeguimientoPedidos seguimiento = new SeguimientoPedidos(lineaTiempo, semaforo,
                CodigosFlota.de(simulacion.getFlota()), 100);
        ConfiguracionMotor configuracion = new ConfiguracionMotor("prueba", "Prueba",
                tipoEscenario, AlgoritmoPlanificacion.GA, LocalDate.of(2026, 1, 1), LocalTime.MIDNIGHT, 2,
                FACTOR,
                SC_SIN_TICK_PROGRAMADO, SA, Integer.MAX_VALUE, pared.instant(), flota);
        PuertoDifusion puerto = new PuertoDifusion() {
            @Override
            public void publicarEstado(MensajeEstadoEjecucion mensaje) {
                // La prueba lee la ultima instantanea desde el motor.
            }

            @Override
            public void publicarEvento(MensajeEventoEjecucion mensaje) {
                eventos.add(mensaje);
            }
        };
        RepositorioEjecucion repositorio = new RepositorioEjecucion() {
            @Override
            public void guardar(RegistroEjecucion registro) {
                guardados.put(registro.id(), registro);
            }

            @Override
            public Optional<RegistroEjecucion> buscar(String id) {
                return Optional.ofNullable(guardados.get(id));
            }

            @Override
            public List<RegistroEjecucion> listar() {
                return List.copyOf(guardados.values());
            }

            @Override
            public int cerrarInterrumpidas(Instant finalizadaEn) {
                return 0;
            }
        };
        return new MotorEjecucion(configuracion, lineaTiempo, 0, HORIZONTE, simulacion, seguimiento,
                new RelojEjecucion(pared, 0, FACTOR), pared,
                new ServicioDifusion(new ConstructorInstantanea(semaforo), puerto),
                PersistenciaEjecucion.soloRegistro(repositorio),
                Executors.newSingleThreadScheduledExecutor());
    }

    private static List<Pedido> pedidos() {
        return List.of(
                new Pedido(1, new Nodo(30, 18), 3, 0, PLAZO_REGULAR),
                new Pedido(2, new Nodo(20, 30), 5, 0, PLAZO_REGULAR),
                new Pedido(3, new Nodo(50, 25), 2, 45, PLAZO_REGULAR),
                new Pedido(4, new Nodo(10, 40), 6, 90, PLAZO_REGULAR),
                new Pedido(5, new Nodo(60, 30), 4, 200, PLAZO_REGULAR));
    }
}
