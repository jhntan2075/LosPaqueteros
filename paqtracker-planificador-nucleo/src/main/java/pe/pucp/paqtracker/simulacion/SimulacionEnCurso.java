package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Averia;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.MantenimientoProgramado;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.SolucionRuteo;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.ListIterator;
import java.util.Map;

/**
 * Simulacion que avanza paso a paso. Guarda el estado que cambia de un paso al
 * siguiente (pedidos por llegar, cola, unidades en transito y resultado
 * acumulado) y aplica en cada paso la misma secuencia que el bucle de
 * {@link Orquestador#simular(int, boolean)}: cierre de dia, recarga, averias,
 * liberacion de unidades y de averiadas, refrigerios, ingreso de pedidos,
 * despacho directo de urgentes y planificacion con despacho.
 *
 * Permite que la API conduzca la simulacion con su propio reloj (real o
 * acelerado), que lea el estado entre pasos y que agregue pedidos registrados
 * en vivo. Cada paso revisa ademas si un pedido de la cola vencio sin
 * despacharse, para declarar el colapso en ese mismo paso. No es segura para
 * hilos: debe usarla un solo hilo.
 */
public final class SimulacionEnCurso {

    private static final long NANOSEGUNDOS_POR_MILISEGUNDO = 1_000_000L;
    private static final int SIN_PASOS = -1;

    private final Orquestador orquestador;
    private final boolean detenerEnColapso;
    private final LinkedList<Pedido> porLlegar;
    private final LinkedList<Averia> averiasPorOcurrir;
    private final List<Pedido> cola = new ArrayList<>();
    private final List<UnidadEnTransito> enRuta = new ArrayList<>();
    private final List<Orquestador.EventoPosicion> traslados = new ArrayList<>();
    private final List<Orquestador.EventoDisponible> disponibles = new ArrayList<>();
    private final List<Bloqueo> bloqueosPorRetrazar = new ArrayList<>();
    private final ResultadoSimulacion resultado = new ResultadoSimulacion();
    private int ultimoDiaRecargado;
    private int ultimoDiaObservado;
    private int ultimoInstante = SIN_PASOS;
    private boolean detenida;

    /**
     * @param orquestador      orquestador con la configuracion y las operaciones de cada paso
     * @param pedidos          pedidos del horizonte ordenados por instante de registro
     * @param averias          averias programadas del horizonte ordenadas por instante
     * @param detenerEnColapso verdadero para detenerse en el primer incumplimiento (CU-17)
     */
    SimulacionEnCurso(Orquestador orquestador, List<Pedido> pedidos, List<Averia> averias,
                      boolean detenerEnColapso) {
        this.orquestador = orquestador;
        this.porLlegar = new LinkedList<>(pedidos);
        this.averiasPorOcurrir = new LinkedList<>(averias);
        this.detenerEnColapso = detenerEnColapso;
    }

    /**
     * Avanza el reloj hasta el instante indicado y ejecuta un paso completo.
     *
     * @param instante instante del paso; debe ser mayor que el del paso anterior
     * @return lo ocurrido en el paso
     * @throws IllegalArgumentException si el instante no avanza
     * @throws IllegalStateException    si la simulacion ya se detuvo por colapso
     */
    public ResultadoPaso avanzar(int instante) {
        return avanzar(instante, true);
    }

    /**
     * Avanza el reloj hasta el instante indicado y ejecuta un paso. El paso que dispara una averia en vivo
     * no planifica: la averia se repara en el momento (trasvase o respaldo) y la cola espera al siguiente
     * salto Sa, para no alterar su ritmo.
     *
     * @param instante   instante del paso; debe ser mayor que el del paso anterior
     * @param planificar falso para no despachar urgentes ni planificar la cola en este paso
     * @return lo ocurrido en el paso
     * @throws IllegalArgumentException si el instante no avanza
     * @throws IllegalStateException    si la simulacion ya se detuvo por colapso
     */
    public ResultadoPaso avanzar(int instante, boolean planificar) {
        if (instante <= ultimoInstante) {
            throw new IllegalArgumentException(
                    "El instante " + instante + " no avanza respecto de " + ultimoInstante);
        }
        if (detenida) {
            throw new IllegalStateException("La simulacion se detuvo por colapso en " + ultimoInstante);
        }
        boolean colapsoPrevio = huboColapso();
        ultimoDiaObservado = orquestador.observarCierreDeDia(instante, ultimoDiaObservado, cola, resultado);
        ultimoDiaRecargado = orquestador.recargarAlmacenes(instante, ultimoDiaRecargado);
        List<AveriaAplicada> averias = orquestador.procesarAverias(averiasPorOcurrir, instante, enRuta, traslados,
                disponibles, resultado);
        List<Tramo> entregas = entregasCompletadas(instante, averias);
        List<Vehiculo> liberadas = orquestador.liberarUnidades(enRuta, instante);
        List<Vehiculo> reincorporadas = orquestador.liberarAveriados(traslados, disponibles, enRuta, instante);
        List<UnidadEnTransito> recalculadas = retrazarPorBloqueosNuevos(instante);
        orquestador.actualizarEstadosPorTurno(instante);
        List<Pedido> incorporados = orquestador.incorporarPedidos(porLlegar, cola, instante);
        orquestador.detectarVencidosEnCola(cola, instante, resultado);
        int despachadasAntes = enRuta.size();
        Planificacion planificacion = planificar ? despacharPendientes(instante)
                : Planificacion.ninguna();
        if (planificar && !debeDetenerse()) {
            orquestador.reposicionarVaradas(enRuta, instante, resultado);
        }
        detenida = debeDetenerse();
        ultimoInstante = instante;
        List<UnidadEnTransito> despachadas = new ArrayList<>();
        averias.forEach(averia -> despachadas.addAll(averia.respaldos()));
        despachadas.addAll(enRuta.subList(despachadasAntes, enRuta.size()));
        return new ResultadoPaso(instante, incorporados, entregas, liberadas, despachadas,
                planificacion.tiempoComputoMs(), planificacion.fitness(), !colapsoPrevio && huboColapso(),
                averias, reincorporadas, planificacion.desvios(), recalculadas);
    }

    /**
     * Agrega bloqueos registrados en vivo. Rigen de inmediato para todo lo que se planifique y, en el paso
     * siguiente, se re-trazan las unidades en ruta cuyo camino pendiente los cruza.
     *
     * @param bloqueos bloqueos a agregar
     * @throws IllegalStateException si la simulacion se detuvo
     */
    public void agregarBloqueos(List<Bloqueo> bloqueos) {
        if (detenida) {
            throw new IllegalStateException("La simulacion se detuvo por colapso en " + ultimoInstante);
        }
        orquestador.agregarBloqueos(bloqueos);
        bloqueosPorRetrazar.addAll(bloqueos);
    }

    private List<UnidadEnTransito> retrazarPorBloqueosNuevos(int instante) {
        if (bloqueosPorRetrazar.isEmpty()) {
            return List.of();
        }
        List<UnidadEnTransito> recalculadas = orquestador.retrazarPorBloqueos(List.copyOf(bloqueosPorRetrazar),
                enRuta, instante, resultado);
        bloqueosPorRetrazar.clear();
        return recalculadas;
    }

    /**
     * Agrega una averia registrada en vivo. Se aplica en el primer paso cuyo instante alcance el de la
     * averia, y ese paso repara lo que la averia afecte. Conserva el orden por instante.
     *
     * @param averia averia a agregar; su instante debe ser posterior al ultimo paso
     * @throws IllegalArgumentException si la averia es nula, su unidad no existe o su instante ya paso
     * @throws IllegalStateException    si la unidad ya esta averiada, ya tiene una averia pendiente o la
     *                                  simulacion se detuvo
     */
    public void agregarAveria(Averia averia) {
        orquestador.validarAveria(averia, averiasPorOcurrir);
        if (detenida) {
            throw new IllegalStateException("La simulacion se detuvo por colapso en " + ultimoInstante);
        }
        if (averia.getInstante() <= ultimoInstante) {
            throw new IllegalArgumentException("La averia en " + averia.getInstante()
                    + " no es posterior al ultimo paso, en " + ultimoInstante);
        }
        ListIterator<Averia> iterador = averiasPorOcurrir.listIterator();
        while (iterador.hasNext()) {
            if (iterador.next().getInstante() > averia.getInstante()) {
                iterador.previous();
                break;
            }
        }
        iterador.add(averia);
    }

    /**
     * @param idVehiculo identificador de la unidad
     * @return verdadero si la unidad tiene una averia agregada que aun no se aplica
     */
    public boolean tieneAveriaPendiente(int idVehiculo) {
        return averiasPorOcurrir.stream().anyMatch(averia -> averia.getIdVehiculo() == idVehiculo);
    }

    /**
     * Cierra la simulacion al llegar al horizonte: los pedidos que quedaron sin
     * entregar y cuyo plazo ya vencio cuentan como incumplidos.
     *
     * @param instanteFinal instante final de la simulacion
     */
    public void cerrar(int instanteFinal) {
        orquestador.registrarPedidosPendientes(porLlegar, cola, instanteFinal, resultado);
    }

    /**
     * Agrega un pedido registrado en vivo. Entra a la cola en el primer paso
     * cuyo instante alcance su registro; si ese instante ya paso, en el
     * siguiente paso. Conserva el orden por instante de registro.
     *
     * @param pedido pedido a agregar
     * @throws IllegalArgumentException si el pedido es nulo
     */
    public void agregarPedido(Pedido pedido) {
        if (pedido == null) {
            throw new IllegalArgumentException("El pedido a agregar es nulo");
        }
        ListIterator<Pedido> iterador = porLlegar.listIterator();
        while (iterador.hasNext()) {
            if (iterador.next().getInstanteRegistro() > pedido.getInstanteRegistro()) {
                iterador.previous();
                break;
            }
        }
        iterador.add(pedido);
    }

    /**
     * Amplia el horizonte de datos de la simulacion con el tramo siguiente: sus pedidos, bloqueos y
     * mantenimientos. Lo usa la simulacion hasta el colapso, que no tiene horizonte fijo y carga los datos
     * por tramos para no tenerlos todos en memoria desde el inicio.
     *
     * @param pedidos         pedidos del tramo
     * @param bloqueos        bloqueos del tramo que la simulacion aun no tiene
     * @param mantenimientos  ventanas de mantenimiento del tramo
     * @throws IllegalArgumentException si un mantenimiento es de una unidad que no existe
     */
    public void ampliar(List<Pedido> pedidos, List<Bloqueo> bloqueos, List<MantenimientoProgramado> mantenimientos) {
        List<Pedido> ordenados = new ArrayList<>(pedidos);
        ordenados.sort(Comparator.comparingInt(Pedido::getInstanteRegistro));
        if (porLlegar.isEmpty() || ordenados.isEmpty()
                || porLlegar.getLast().getInstanteRegistro() <= ordenados.get(0).getInstanteRegistro()) {
            porLlegar.addAll(ordenados);
        } else {
            ordenados.forEach(this::agregarPedido);
        }
        orquestador.agregarBloqueos(bloqueos);
        orquestador.agregarMantenimientos(mantenimientos);
    }

    /**
     * @return verdadero si ya se declaro el colapso logistico
     */
    public boolean huboColapso() {
        return resultado.getInstanteColapso() >= 0;
    }

    /**
     * @return verdadero si la simulacion se detuvo por colapso y no admite mas pasos
     */
    public boolean estaDetenida() {
        return detenida;
    }

    /**
     * @return instante del ultimo paso ejecutado, o -1 si aun no hubo pasos
     */
    public int getUltimoInstante() {
        return ultimoInstante;
    }

    /**
     * @return pedidos ingresados y aun no despachados, inmodificables
     */
    public List<Pedido> getCola() {
        return Collections.unmodifiableList(cola);
    }

    /**
     * @return cantidad de pedidos cuyo instante de registro aun no llega
     */
    public int getPedidosPorLlegar() {
        return porLlegar.size();
    }

    /**
     * @return unidades en transito, inmodificables
     */
    public List<UnidadEnTransito> getUnidadesEnTransito() {
        return Collections.unmodifiableList(enRuta);
    }

    /**
     * @return flota completa de la simulacion
     */
    public List<Vehiculo> getFlota() {
        return orquestador.getFlota();
    }

    /**
     * @return duraciones configuradas con que se crean las averias de esta simulacion (B07-B09)
     */
    public pe.pucp.paqtracker.modelo.ParametrosDominio.ParametrosAveria getDuracionesAveria() {
        return orquestador.getDuracionesAveria();
    }

    /**
     * @return almacenes de la simulacion, con su stock vigente
     */
    public List<Almacen> getAlmacenes() {
        return orquestador.getAlmacenes();
    }

    /**
     * @return bloqueos programados de la simulacion, de solo lectura
     */
    public List<Bloqueo> getBloqueos() {
        return orquestador.getBloqueos();
    }

    /**
     * @return resultado acumulado; es el mismo objeto que sigue cambiando en cada paso
     */
    public ResultadoSimulacion getResultado() {
        return resultado;
    }

    private boolean debeDetenerse() {
        return detenerEnColapso && huboColapso();
    }

    /** Ta y fitness de la planificacion de un paso, y los desvios de unidades en ruta que siguieron al plan. */
    private record Planificacion(long tiempoComputoMs, double fitness, List<Desvio> desvios) {

        static Planificacion ninguna() {
            return new Planificacion(ResultadoPaso.SIN_PLANIFICACION, 0.0, List.of());
        }
    }

    /**
     * Despacha los urgentes y, si queda algo por atender (cola o entregas liberadas por una averia),
     * planifica y despacha el resto. Lo que siga en la cola sin unidad libre que lo entregue a tiempo puede
     * tomarlo una unidad en ruta que se desvia.
     *
     * @param instante instante actual del reloj
     * @return Ta y fitness del plan, o {@link ResultadoPaso#SIN_PLANIFICACION} si no planifico, y los desvios
     */
    private Planificacion despacharPendientes(int instante) {
        int unidadesUrgentes = orquestador.despacharUrgentes(cola, enRuta, instante, resultado);
        if (debeDetenerse()) {
            return Planificacion.ninguna();
        }
        if (cola.isEmpty() && !orquestador.hayEntregasLiberadas()) {
            resultado.actualizarPico(unidadesUrgentes);
            return Planificacion.ninguna();
        }
        long computoPrevio = resultado.getTiempoComputoTotalMs();
        SolucionRuteo plan = planificar(instante);
        orquestador.despachar(plan, cola, enRuta, instante, resultado, unidadesUrgentes);
        List<Desvio> desvios = debeDetenerse() ? List.of()
                : orquestador.desviarEnRuta(cola, enRuta, instante, resultado);
        return new Planificacion(resultado.getTiempoComputoTotalMs() - computoPrevio, plan.getFitness(), desvios);
    }

    /**
     * Ordena la cola por hora limite, planifica y registra Ta y el fitness del
     * plan en el resultado.
     *
     * @param instante instante actual del reloj
     * @return plan producido por el planificador
     */
    private SolucionRuteo planificar(int instante) {
        cola.sort(Comparator.comparingInt(Pedido::getHoraLimite));
        long inicioComputo = System.nanoTime();
        SolucionRuteo plan = orquestador.replanificar(cola, instante);
        resultado.registrarTiempoComputo((System.nanoTime() - inicioComputo) / NANOSEGUNDOS_POR_MILISEGUNDO);
        resultado.incrementarReplanificaciones();
        resultado.sumarFitness(plan.getFitness());
        return plan;
    }

    /**
     * Tramos de entrega cuya llegada cayo entre el paso anterior (exclusive) y el actual (inclusive).
     * Se calcula antes de liberar las unidades, porque una unidad puede entregar y volver al almacen
     * dentro del mismo intervalo, y despues de aplicar las averias: del recorrido interrumpido solo
     * cuenta lo que llego hasta el instante de la averia, y del recorrido reanudado (tipo 1) solo lo
     * posterior, para no reportar dos veces ni reportar algo que la averia impidio.
     *
     * @param instante instante del paso actual
     * @param averias  averias aplicadas en este paso
     * @return tramos de entrega completados en el intervalo
     */
    private List<Tramo> entregasCompletadas(int instante, List<AveriaAplicada> averias) {
        List<Tramo> completadas = new ArrayList<>();
        Map<Vehiculo, Integer> cortes = new HashMap<>();
        for (AveriaAplicada averia : averias) {
            if (averia.transitoInterrumpido() != null) {
                int corte = averia.averia().getInstante();
                agregarEntregas(averia.transitoInterrumpido(), ultimoInstante, Math.min(corte, instante), completadas);
                cortes.put(averia.vehiculo(), corte);
            }
        }
        for (UnidadEnTransito unidad : enRuta) {
            int desde = Math.max(ultimoInstante, cortes.getOrDefault(unidad.getVehiculo(), ultimoInstante));
            agregarEntregas(unidad, desde, instante, completadas);
        }
        return completadas;
    }

    private static void agregarEntregas(UnidadEnTransito unidad, int desde, int hasta, List<Tramo> completadas) {
        for (Tramo tramo : unidad.getTramos()) {
            if (tramo.esEntrega() && tramo.getLlegada() > desde && tramo.getLlegada() <= hasta) {
                completadas.add(tramo);
            }
        }
    }
}
