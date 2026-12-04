package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Averia;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.Entrega;
import pe.pucp.paqtracker.modelo.EscenarioOperativo;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.MantenimientoProgramado;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.ParametrosDominio;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.Ruta;
import pe.pucp.paqtracker.modelo.SolucionRuteo;
import pe.pucp.paqtracker.modelo.TipoAveria;
import pe.pucp.paqtracker.modelo.TipoTramo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.planificador.AlgoritmoMetaheuristico;
import pe.pucp.paqtracker.planificador.PlanificadorGA;
import pe.pucp.paqtracker.planificador.comun.Fragmentador;
import pe.pucp.paqtracker.planificador.comun.InventarioProyectado;
import pe.pucp.paqtracker.planificador.comun.Reparador;
import pe.pucp.paqtracker.util.CalculadoraTiempos;
import pe.pucp.paqtracker.util.CalendarioTurnos;
import pe.pucp.paqtracker.util.TrayectoUnidad;
import pe.pucp.paqtracker.util.Malla;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.Iterator;
import java.util.List;
import java.util.ListIterator;
import java.util.Map;
import java.util.Queue;
import java.util.Set;
import java.util.function.LongFunction;

/**
 * Orquestador dinamico del planificador. Simula la operacion en el tiempo: el
 * reloj avanza en pasos de Sa minutos y en cada paso el planificador corre solo
 * sobre los pedidos que ya llegaron a la cola y las unidades libres. Las
 * unidades salen de inmediato al planificarse y vuelven a estar libres cuando
 * terminan su ruta, en el almacen de destino.
 *
 * Los bloqueos son programados: se consultan via la malla al calcular tiempos.
 * El metodo replanificar es el punto de disparo: lo invoca cada paso del reloj
 * y tambien el paso que quien conduce la simulacion ejecuta fuera del salto Sa
 * ante un evento (pedido o averia registrados en vivo).
 *
 * Una averia inmoviliza solo a su unidad, que el planificador deja de ver hasta
 * reincorporarse; el resto de la flota sigue (LE-incidencias, CU-13).
 *
 * Tras despachar el plan, un pedido de la cola que las unidades libres ya no
 * entregan a tiempo puede tomarlo una unidad en ruta con la carga que lleva,
 * cediendo entregas de plazo holgado ({@link GestorDesvio}).
 *
 * Guarda la configuracion y las operaciones de cada paso; el estado que cambia
 * entre pasos vive en {@link SimulacionEnCurso}. {@link #simular} corre la
 * simulacion completa de una vez (experimentacion) y {@link #iniciar} entrega
 * la simulacion para que un reloj externo la avance paso a paso (API).
 */
public final class Orquestador {

    private static final int MINUTOS_POR_DIA = 1440;
    private static final int PRIMER_ID_LIBERADA = -1;

    private final List<Almacen> almacenes;
    private final List<Vehiculo> flota;
    private final List<Pedido> pedidos;
    private final List<Averia> averias;
    private final Malla malla;
    private final int saMinutos;
    private final int tiempoServicio;
    private final int plazoMaximo;
    private final int plazoDespachoDirecto;
    private final long semilla;
    private final LongFunction<AlgoritmoMetaheuristico> fabricaAlgoritmo;
    private final ParametrosDominio.ParametrosAveria duracionesAveria;
    /** Mayor capacidad entre las unidades de la flota, con los parametros configurados de cada tipo. */
    private final int capacidadMaxima;

    /** Revisa cada ruta del plan antes de que salga y retiene lo que no conviene despachar. */
    private final FiltroDespacho filtroDespacho;
    private ObservadorSimulacion observador;

    /** Ventanas de mantenimiento preventivo de cada unidad, por su identificador. */
    private Map<Integer, List<MantenimientoProgramado>> mantenimientos = Map.of();

    /** Verdadero si las unidades en ruta pueden desviarse a un pedido urgente; activo por defecto. */
    private boolean desvioEnRuta = true;

    /**
     * Activa o desactiva el desvio de unidades en ruta hacia pedidos urgentes. Esta activo por defecto en todos
     * los escenarios; apagarlo deja el comportamiento anterior, en que solo las unidades libres en un almacen
     * reciben pedidos nuevos.
     *
     * @param activo verdadero para permitir el desvio
     */
    public void fijarDesvioEnRuta(boolean activo) {
        this.desvioEnRuta = activo;
    }

    /**
     * Programa el mantenimiento preventivo de la flota: en cada ventana la unidad queda en el taller y no
     * se planifica. Una unidad en ruta al empezar su ventana termina la ruta y entra al taller al volver.
     * Sin llamar a este metodo no hay mantenimientos, que es el comportamiento por defecto.
     *
     * @param programados ventanas de mantenimiento
     * @throws IllegalArgumentException si alguna ventana es de una unidad que no existe
     */
    public void fijarMantenimientos(List<MantenimientoProgramado> programados) {
        Map<Integer, List<MantenimientoProgramado>> porUnidad = new HashMap<>();
        for (MantenimientoProgramado mantenimiento : programados) {
            if (buscarVehiculo(mantenimiento.idVehiculo()) == null) {
                throw new IllegalArgumentException("Mantenimiento de una unidad que no existe: " + mantenimiento);
            }
            porUnidad.computeIfAbsent(mantenimiento.idVehiculo(), id -> new ArrayList<>()).add(mantenimiento);
        }
        this.mantenimientos = Map.copyOf(porUnidad);
    }

    /**
     * Suma ventanas de mantenimiento a las ya programadas, por ejemplo las del siguiente tramo de una
     * simulacion sin horizonte fijo.
     *
     * @param programados ventanas nuevas
     * @throws IllegalArgumentException si alguna ventana es de una unidad que no existe
     */
    void agregarMantenimientos(List<MantenimientoProgramado> programados) {
        if (programados.isEmpty()) {
            return;
        }
        List<MantenimientoProgramado> todos = new ArrayList<>();
        mantenimientos.values().forEach(todos::addAll);
        todos.addAll(programados);
        fijarMantenimientos(todos);
    }

    /**
     * @param nuevos bloqueos programados que se suman a los de la malla
     */
    void agregarBloqueos(List<Bloqueo> nuevos) {
        malla.agregarBloqueos(nuevos);
    }

    private boolean enMantenimiento(Vehiculo vehiculo, int instante) {
        List<MantenimientoProgramado> ventanas = mantenimientos.get(vehiculo.getId());
        return ventanas != null && ventanas.stream().anyMatch(ventana -> ventana.vigenteEn(instante));
    }

    /**
     * Instala un observador que recibe el cierre de cada dia simulado. Sirve
     * para tomar los cortes por horizonte del experimento numerico sin partir
     * la simulacion en corridas independientes. Con el observador en null, que
     * es el valor por defecto, la simulacion se comporta igual que siempre.
     *
     * @param observador observador a instalar, o null para no observar
     */
    public void fijarObservador(ObservadorSimulacion observador) {
        this.observador = observador;
    }

    /**
     * Entregas liberadas por una averia, pendientes de replanificar. Se
     * limpia al inicio de cada {@link #iniciar}; es estado de la corrida, no
     * configuracion, pero vive como campo porque {@link #construirEscenario}
     * y {@link #replanificar} la necesitan sin cambiar su firma publica.
     */
    private final List<Entrega> liberadas = new ArrayList<>();

    /**
     * Siguiente identificador para una entrega liberada. Son negativos para no chocar con los que el
     * {@link Fragmentador} asigna desde cero en cada ciclo: el cruce del GA identifica las entregas por
     * su identificador. Se reinicia con {@link #liberadas}.
     */
    private int siguienteIdLiberada = PRIMER_ID_LIBERADA;

    /**
     * Crea un orquestador que planifica con el algoritmo genetico.
     *
     * @param almacenes            almacenes del sistema
     * @param flota                flota completa
     * @param pedidos              pedidos del horizonte, con registro absoluto
     * @param averias              averias programadas del horizonte
     * @param malla                malla con bloqueos programados
     * @param saMinutos            paso del reloj en minutos
     * @param tiempoServicio       acondicionamiento por entrega en minutos
     * @param plazoMaximo          plazo maximo del catalogo, para ponderar urgencia
     * @param plazoDespachoDirecto plazo maximo, en minutos, para despacho directo sin pasar por el GA
     * @param semilla              semilla base para reproducibilidad
     */
    public Orquestador(List<Almacen> almacenes, List<Vehiculo> flota, List<Pedido> pedidos,
                       List<Averia> averias, Malla malla, int saMinutos, int tiempoServicio, int plazoMaximo,
                       int plazoDespachoDirecto, long semilla) {
        this(almacenes, flota, pedidos, averias, malla, saMinutos, tiempoServicio, plazoMaximo,
                plazoDespachoDirecto, semilla, PlanificadorGA::new);
    }

    /**
     * Crea un orquestador que planifica con el algoritmo indicado.
     *
     * @param almacenes            almacenes del sistema
     * @param flota                flota completa
     * @param pedidos              pedidos del horizonte, con registro absoluto
     * @param averias              averias programadas del horizonte
     * @param malla                malla con bloqueos programados
     * @param saMinutos            paso del reloj en minutos
     * @param tiempoServicio       acondicionamiento por entrega en minutos
     * @param plazoMaximo          plazo maximo del catalogo, para ponderar urgencia
     * @param plazoDespachoDirecto plazo maximo, en minutos, para despacho directo sin pasar por el planificador
     * @param semilla              semilla base para reproducibilidad
     * @param fabricaAlgoritmo     crea el algoritmo de cada ciclo a partir de su semilla
     * @throws IllegalArgumentException si una averia programada es sobre una unidad que no existe
     */
    public Orquestador(List<Almacen> almacenes, List<Vehiculo> flota, List<Pedido> pedidos,
                       List<Averia> averias, Malla malla, int saMinutos, int tiempoServicio, int plazoMaximo,
                       int plazoDespachoDirecto, long semilla,
                       LongFunction<AlgoritmoMetaheuristico> fabricaAlgoritmo) {
        this(almacenes, flota, pedidos, averias, malla, saMinutos, tiempoServicio, plazoMaximo,
                plazoDespachoDirecto, semilla, fabricaAlgoritmo, ParametrosDominio.ParametrosAveria.porDefecto());
    }

    /**
     * Crea un orquestador con el algoritmo indicado y las duraciones de averia configuradas (B07-B09).
     *
     * @param almacenes            almacenes del sistema
     * @param flota                flota completa
     * @param pedidos              pedidos del horizonte, con registro absoluto
     * @param averias              averias programadas del horizonte
     * @param malla                malla con bloqueos programados
     * @param saMinutos            paso del reloj en minutos
     * @param tiempoServicio       acondicionamiento por entrega en minutos
     * @param plazoMaximo          plazo maximo del catalogo, para ponderar urgencia
     * @param plazoDespachoDirecto plazo maximo, en minutos, para despacho directo sin pasar por el planificador
     * @param semilla              semilla base para reproducibilidad
     * @param fabricaAlgoritmo     crea el algoritmo de cada ciclo a partir de su semilla
     * @param duracionesAveria     duraciones con que se crean las averias registradas en vivo
     * @throws IllegalArgumentException si una averia programada es sobre una unidad que no existe
     */
    public Orquestador(List<Almacen> almacenes, List<Vehiculo> flota, List<Pedido> pedidos,
                       List<Averia> averias, Malla malla, int saMinutos, int tiempoServicio, int plazoMaximo,
                       int plazoDespachoDirecto, long semilla,
                       LongFunction<AlgoritmoMetaheuristico> fabricaAlgoritmo,
                       ParametrosDominio.ParametrosAveria duracionesAveria) {
        this.fabricaAlgoritmo = fabricaAlgoritmo;
        this.duracionesAveria = duracionesAveria;
        this.capacidadMaxima = flota.stream().mapToInt(Vehiculo::getCapacidad).max()
                .orElse(TipoVehiculo.capacidadMaxima());
        this.almacenes = almacenes;
        this.flota = flota;
        this.pedidos = new ArrayList<>(pedidos);
        this.pedidos.sort(Comparator.comparingInt(Pedido::getInstanteRegistro));
        this.averias = new ArrayList<>(averias);
        this.averias.sort(Comparator.comparingInt(Averia::getInstante));
        for (Averia averia : this.averias) {
            if (buscarVehiculo(averia.getIdVehiculo()) == null) {
                throw new IllegalArgumentException("Averia sobre una unidad que no existe: " + averia);
            }
        }
        this.malla = malla;
        this.saMinutos = saMinutos;
        this.tiempoServicio = tiempoServicio;
        this.plazoMaximo = plazoMaximo;
        this.plazoDespachoDirecto = plazoDespachoDirecto;
        this.semilla = semilla;
        this.filtroDespacho = new FiltroDespacho(almacenes, flota, saMinutos);
    }

    /**
     * @return duraciones con que se crean las averias de esta simulacion
     */
    ParametrosDominio.ParametrosAveria getDuracionesAveria() {
        return duracionesAveria;
    }

    /**
     * Corre la simulacion completa, desde el instante cero hasta el horizonte.
     *
     * @param horizonteMinutos instante final de la simulacion en minutos
     * @return resultado agregado de la simulacion
     */
    public ResultadoSimulacion simular(int horizonteMinutos) {
        return simular(horizonteMinutos, false);
    }

    /**
     * Corre la simulacion desde el instante cero hasta el horizonte, con la
     * opcion de cortar apenas se declara el colapso logistico (CU-17). Al
     * cortar por colapso no se contabilizan los pedidos pendientes, porque la
     * ejecucion termina antes de su plazo y no llegaron a incumplir.
     *
     * @param horizonteMinutos  instante final de la simulacion en minutos
     * @param detenerEnColapso  verdadero para terminar en el primer incumplimiento
     * @return resultado agregado de la simulacion
     */
    public ResultadoSimulacion simular(int horizonteMinutos, boolean detenerEnColapso) {
        SimulacionEnCurso simulacion = iniciar(detenerEnColapso);
        for (int instante = 0; instante <= horizonteMinutos; instante += saMinutos) {
            simulacion.avanzar(instante);
            if (simulacion.estaDetenida()) {
                return simulacion.getResultado();
            }
        }
        simulacion.cerrar(horizonteMinutos);
        return simulacion.getResultado();
    }

    /**
     * Prepara una simulacion que avanza paso a paso, para que la conduzca un
     * reloj externo (la API). Los pasos deben respetar el salto Sa del
     * orquestador para reproducir el comportamiento de {@link #simular}.
     *
     * @param detenerEnColapso verdadero para detenerse en el primer incumplimiento (CU-17)
     * @return simulacion lista para su primer paso
     */
    public SimulacionEnCurso iniciar(boolean detenerEnColapso) {
        liberadas.clear();
        siguienteIdLiberada = PRIMER_ID_LIBERADA;
        return new SimulacionEnCurso(this, pedidos, averias, detenerEnColapso);
    }

    /**
     * @return verdadero si hay entregas liberadas por una averia que aun no se replanifican
     */
    boolean hayEntregasLiberadas() {
        return !liberadas.isEmpty();
    }

    /**
     * @return salto del reloj Sa, en minutos
     */
    public int getSaMinutos() {
        return saMinutos;
    }

    /**
     * @return flota completa; sus estados y posiciones cambian durante la simulacion
     */
    public List<Vehiculo> getFlota() {
        return flota;
    }

    /**
     * @return almacenes; su stock cambia durante la simulacion
     */
    public List<Almacen> getAlmacenes() {
        return almacenes;
    }

    /**
     * @return bloqueos programados de la simulacion, de solo lectura
     */
    public List<Bloqueo> getBloqueos() {
        return malla.getBloqueos();
    }

    /**
     * Notifica al observador el cierre de cada dia simulado que haya quedado
     * atras desde la ultima notificacion. Al llegar el reloj al primer instante
     * de un dia nuevo, el dia anterior ya esta completo: el estado acumulado
     * que se entrega corresponde a su corte.
     *
     * @param instante          instante actual del reloj
     * @param ultimoDiaObservado ultimo dia ya notificado, cero si ninguno
     * @param cola              cola de pedidos por planificar
     * @param resultado         resultado acumulado hasta el momento
     * @return ultimo dia notificado tras esta llamada
     */
    int observarCierreDeDia(int instante, int ultimoDiaObservado, List<Pedido> cola,
                                     ResultadoSimulacion resultado) {
        if (observador == null) {
            return ultimoDiaObservado;
        }
        int diaCumplido = instante / MINUTOS_POR_DIA;
        while (ultimoDiaObservado < diaCumplido) {
            ultimoDiaObservado++;
            observador.alCerrarDia(ultimoDiaObservado, resultado, cola.size());
        }
        return ultimoDiaObservado;
    }

    /** Evento pendiente: traslada una unidad averiada (tipo 2 o 3) a un almacen al instante dado. */
    record EventoPosicion(Vehiculo vehiculo, int instante, Almacen destino) {
    }

    /** Evento pendiente: reincorpora una unidad averiada al instante dado. */
    record EventoDisponible(Vehiculo vehiculo, int instante) {
    }

    /**
     * Registra como incumplidos los pedidos que terminaron sin ser entregados
     * y cuyo plazo ya vencio al finalizar la simulacion.
     *
     * @param porLlegar pedidos que aun no ingresaron a la cola
     * @param cola pedidos ingresados pero no despachados
     * @param instanteFinal instante final de la simulacion
     * @param resultado resultado agregado a actualizar
     */
    void registrarPedidosPendientes(Queue<Pedido> porLlegar, List<Pedido> cola,
                                             int instanteFinal, ResultadoSimulacion resultado) {
        List<Pedido> pendientes = new ArrayList<>(porLlegar);
        pendientes.addAll(cola);
        for (Pedido pedido : pendientes) {
            if (pedido.getHoraLimite() <= instanteFinal) {
                resultado.sumarIncumplimientos(1);
                resultado.registrarColapso(ColapsoLogistico.porPlazoVencidoSinDespacho(pedido));
                resultado.getDetalleIncumplimientos().add(String.format(
                        "pedido %d: hora limite %d, no fue entregado",
                        pedido.getId(), pedido.getHoraLimite()));
            }
        }
        for (Entrega entrega : liberadas) {
            if (entrega.getHoraLimite() <= instanteFinal) {
                resultado.sumarIncumplimientos(1);
                resultado.registrarColapso(ColapsoLogistico.porPlazoVencidoSinDespacho(entrega.getIdPedido(),
                        entrega.getHoraLimite()));
                resultado.getDetalleIncumplimientos().add(String.format(
                        "pedido %d: hora limite %d, liberado por averia o desvio y no fue entregado",
                        entrega.getIdPedido(), entrega.getHoraLimite()));
            }
        }
    }

    /**
     * Declara el colapso si algun pedido de la cola llego a su hora limite sin
     * despacharse. Sin esta revision, un pedido varado en la cola solo se
     * detectaba al cerrar el horizonte y la simulacion seguia despues del
     * colapso real. No suma incumplimientos: el pedido aun puede salir tarde en
     * un despacho, o contarse al cerrar, y se contaria dos veces.
     *
     * @param cola      cola de pedidos por planificar
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     */
    void detectarVencidosEnCola(List<Pedido> cola, int instante, ResultadoSimulacion resultado) {
        cola.stream()
                .filter(pedido -> pedido.getHoraLimite() <= instante)
                .min(Comparator.comparingInt(Pedido::getHoraLimite))
                .ifPresent(pedido -> resultado.registrarColapso(ColapsoLogistico.porPlazoVencidoSinDespacho(pedido)));
        liberadas.stream()
                .filter(entrega -> entrega.getHoraLimite() <= instante)
                .min(Comparator.comparingInt(Entrega::getHoraLimite))
                .ifPresent(entrega -> resultado.registrarColapso(ColapsoLogistico.porPlazoVencidoSinDespacho(
                        entrega.getIdPedido(), entrega.getHoraLimite())));
    }

    /**
     * Recarga los almacenes intermedios al cruzar la medianoche (23:59:59 del
     * dia anterior). La recarga es instantanea y deja el stock en su capacidad
     * maxima; el central no la necesita.
     *
     * @param instante           instante actual del reloj
     * @param ultimoDiaRecargado ultimo dia en que se recargo
     * @return dia vigente tras la recarga
     */
    int recargarAlmacenes(int instante, int ultimoDiaRecargado) {
        int dia = instante / MINUTOS_POR_DIA;
        if (dia > ultimoDiaRecargado) {
            for (Almacen almacen : almacenes) {
                almacen.recargar();
            }
        }
        return dia;
    }

    /**
     * Descuenta del almacen de salida la carga de una ruta despachada y
     * registra su costo segun el tipo de unidad.
     *
     * @param ruta      ruta despachada
     * @param distancia kilometros recorridos por la ruta
     * @param resultado resultado agregado a actualizar
     */
    private void registrarSalida(Ruta ruta, int distancia, ResultadoSimulacion resultado) {
        ruta.getOrigen().descontar(ruta.getCarga());
        resultado.sumarCosto(distancia * ruta.getVehiculo().getCostoPorKm());
    }

    /**
     * Valida una averia antes de programarla: la unidad debe existir y no estar averiada ni tener otra
     * averia pendiente. Falla rapido para que quien la registra reciba un error claro en lugar de que
     * se descarte al procesarla.
     *
     * @param averia     averia a validar
     * @param pendientes averias programadas que aun no se aplican
     * @throws IllegalArgumentException si la averia es nula o la unidad no existe
     * @throws IllegalStateException    si la unidad ya esta averiada o tiene otra averia pendiente
     */
    void validarAveria(Averia averia, Iterable<Averia> pendientes) {
        if (averia == null) {
            throw new IllegalArgumentException("La averia a agregar es nula");
        }
        Vehiculo vehiculo = buscarVehiculo(averia.getIdVehiculo());
        if (vehiculo == null) {
            throw new IllegalArgumentException("No existe la unidad " + averia.getIdVehiculo());
        }
        if (vehiculo.getEstado() == EstadoVehiculo.AVERIADA) {
            throw new IllegalStateException("La unidad " + vehiculo + " ya esta averiada");
        }
        for (Averia pendiente : pendientes) {
            if (pendiente.getIdVehiculo() == averia.getIdVehiculo()) {
                throw new IllegalStateException("La unidad " + vehiculo + " ya tiene una averia pendiente");
            }
        }
    }

    /**
     * Aplica las averias cuyo instante ya llego. Una averia programada sobre una unidad que ya esta
     * averiada se ignora: solo puede venir de la lista inicial (experimentacion), porque las que se
     * agregan en vivo se validan con {@link #validarAveria}.
     *
     * @param averiasPorOcurrir cola de averias pendientes, ordenada por instante
     * @param instante          instante actual del reloj
     * @param enRuta            unidades en transito (se retira o se reemplaza la averiada)
     * @param traslados         eventos de traslado pendientes (se agregan)
     * @param disponibles       eventos de reincorporacion pendientes (se agregan)
     * @param resultado         resultado agregado a actualizar
     * @return averias aplicadas en este paso, en orden de instante
     */
    List<AveriaAplicada> procesarAverias(Queue<Averia> averiasPorOcurrir, int instante,
                                         List<UnidadEnTransito> enRuta, List<EventoPosicion> traslados,
                                         List<EventoDisponible> disponibles, ResultadoSimulacion resultado) {
        List<AveriaAplicada> aplicadas = new ArrayList<>();
        while (!averiasPorOcurrir.isEmpty() && averiasPorOcurrir.peek().getInstante() <= instante) {
            Averia averia = averiasPorOcurrir.poll();
            Vehiculo vehiculo = buscarVehiculo(averia.getIdVehiculo());
            if (vehiculo != null && vehiculo.getEstado() != EstadoVehiculo.AVERIADA) {
                aplicadas.add(aplicarAveria(averia, vehiculo, enRuta, instante, resultado));
                programarRecuperacion(averia, vehiculo, traslados, disponibles);
            }
        }
        return aplicadas;
    }

    /**
     * Inmoviliza la unidad en el punto exacto de la averia. Si estaba en ruta, resuelve su carga con
     * {@link #resolverEnRuta}. Si ya habia terminado su ruta, queda en su almacen de destino.
     */
    private AveriaAplicada aplicarAveria(Averia averia, Vehiculo vehiculo, List<UnidadEnTransito> enRuta,
                                         int instante, ResultadoSimulacion resultado) {
        int instanteAveria = averia.getInstante();
        UnidadEnTransito transito = buscarEnTransito(enRuta, vehiculo);
        Resolucion resolucion = Resolucion.vacia(vehiculo.getUbicacionActual());
        if (transito != null && transito.getLibreEn() <= instanteAveria) {
            enRuta.remove(transito);
            vehiculo.setPosicion(transito.getDestino());
            resolucion = Resolucion.vacia(transito.getDestino().getUbicacion());
        } else if (transito != null) {
            resolucion = resolverEnRuta(averia, transito, Math.max(instanteAveria, instante), enRuta, resultado);
        }
        vehiculo.fijarUbicacionAveria(resolucion.ubicacion());
        vehiculo.setEstado(EstadoVehiculo.AVERIADA);
        resultado.registrarAveria();
        int trasladoEn = averia.tieneTraslado() ? averia.getInstanteTraslado() : AveriaAplicada.SIN_TRASLADO;
        return new AveriaAplicada(averia, vehiculo, resolucion.ubicacion(), resolucion.liberadas(),
                resolucion.respaldadas(), transito, resolucion.reanudado(), resolucion.trasbordos(),
                resolucion.respaldos(), averia.getInstanteReincorporacion(), trasladoEn);
    }

    /** Lo que se hizo con la carga de una unidad averiada en ruta. */
    private record Resolucion(Nodo ubicacion, UnidadEnTransito reanudado, List<Trasbordo> trasbordos,
                              List<Entrega> respaldadas, List<UnidadEnTransito> respaldos,
                              List<Entrega> liberadas) {

        static Resolucion vacia(Nodo ubicacion) {
            return new Resolucion(ubicacion, null, List.of(), List.of(), List.of(), List.of());
        }
    }

    /**
     * Resuelve la carga de una unidad averiada en ruta, para cualquier tipo de averia:
     * <ol>
     *   <li>tipo 1: lo que llega a tiempo esperando las 2 h sigue a bordo;</li>
     *   <li>lo demas se trasvasa a unidades en ruta ({@link GestorTrasbordo});</li>
     *   <li>lo que no se trasvasa sale, si llega a tiempo, en una unidad libre de un almacen con stock,
     *       con producto nuevo;</li>
     *   <li>lo que queda sigue a bordo en tipo 1 (llegara tarde) o, en tipo 2 y 3, vuelve a la cola del
     *       siguiente ciclo; su carga fisica va al central con la unidad, que es ilimitado.</li>
     * </ol>
     * No replanifica la cola: solo repara lo que la averia afecto.
     */
    private Resolucion resolverEnRuta(Averia averia, UnidadEnTransito transito, int salida,
                                      List<UnidadEnTransito> enRuta, ResultadoSimulacion resultado) {
        int instanteAveria = averia.getInstante();
        GestorTrasbordo gestor = new GestorTrasbordo(escenarioDirecto(salida), averia.getDuraciones());
        GestorTrasbordo.Decision decision = gestor.decidir(transito, averia.getTipo(), instanteAveria, salida,
                enRuta);
        Map<Entrega, Integer> previas = llegadasPendientes(transito, instanteAveria);
        Map<Entrega, Integer> nuevas = new IdentityHashMap<>();
        Map<Entrega, Vehiculo> portadoras = new IdentityHashMap<>();
        Set<Entrega> quitadas = Collections.newSetFromMap(new IdentityHashMap<>());
        for (Trasbordo trasbordo : decision.trasbordos()) {
            UnidadEnTransito anterior = buscarEnTransito(enRuta, trasbordo.receptora().getVehiculo());
            previas.putAll(llegadasPendientes(anterior, salida));
            reemplazar(anterior, trasbordo.receptora(), enRuta, nuevas, portadoras, resultado);
            quitadas.addAll(trasbordo.entregas());
        }
        int antes = enRuta.size();
        List<Entrega> sinRespaldo = despacharRespaldos(decision.sinRescate(), salida, enRuta, resultado);
        List<UnidadEnTransito> respaldos = new ArrayList<>(enRuta.subList(antes, enRuta.size()));
        Set<Entrega> quedan = Collections.newSetFromMap(new IdentityHashMap<>());
        quedan.addAll(sinRespaldo);
        List<Entrega> respaldadas = decision.sinRescate().stream().filter(entrega -> !quedan.contains(entrega))
                .toList();
        quitadas.addAll(respaldadas);
        UnidadEnTransito reanudado = null;
        List<Entrega> liberadasAhora = List.of();
        if (averia.getTipo() == TipoAveria.TIPO_1) {
            reanudado = gestor.reanudar(transito, instanteAveria, quitadas);
            reemplazar(transito, reanudado, enRuta, nuevas, portadoras, resultado);
        } else {
            UnidadEnTransito.Corte corte = transito.cortarEn(instanteAveria);
            enRuta.remove(transito);
            sumarRecorrido(transito.getVehiculo(), corte.kilometrosRecorridos() - corte.kilometrosTotales(),
                    resultado);
            liberadasAhora = liberar(sinRespaldo);
        }
        reprogramarLlegadas(previas, nuevas, portadoras, instanteAveria, transito.getVehiculo(), resultado);
        return new Resolucion(decision.ubicacion(), reanudado, decision.trasbordos(), respaldadas, respaldos,
                liberadasAhora);
    }

    /** Llegada prevista de cada entrega que la unidad aun no completa en el instante dado. */
    private static Map<Entrega, Integer> llegadasPendientes(UnidadEnTransito transito, int instante) {
        UnidadEnTransito.Corte corte = transito.cortarEn(instante);
        Map<Entrega, Integer> llegadas = new IdentityHashMap<>();
        for (int i = 0; i < corte.entregasPendientes().size(); i++) {
            llegadas.put(corte.entregasPendientes().get(i), corte.tramosPendientes().get(i).getLlegada());
        }
        return llegadas;
    }

    /**
     * Reemplaza el recorrido de una unidad en transito, suma la diferencia de kilometros y anota la nueva
     * llegada de cada entrega del recorrido nuevo y quien la lleva.
     */
    private static void reemplazar(UnidadEnTransito anterior, UnidadEnTransito nuevo, List<UnidadEnTransito> enRuta,
                                   Map<Entrega, Integer> nuevas, Map<Entrega, Vehiculo> portadoras,
                                   ResultadoSimulacion resultado) {
        enRuta.set(enRuta.indexOf(anterior), nuevo);
        sumarRecorrido(nuevo.getVehiculo(), kilometros(nuevo) - kilometros(anterior), resultado);
        Map<Entrega, Integer> llegadas = nuevo.llegadasPorEntrega();
        nuevas.putAll(llegadas);
        llegadas.keySet().forEach(entrega -> portadoras.put(entrega, nuevo.getVehiculo()));
    }

    /**
     * Reemplaza en las metricas la llegada prevista de cada entrega afectada por la nueva (a bordo y
     * desplazada, en una receptora, o retrasada por el desvio de su receptora). Las que ya no lleva nadie
     * (salieron en respaldo o vuelven a la cola) se retiran, porque se cuentan de nuevo al despacharse. Si
     * alguna entrega que llegaba a tiempo pasa a llegar tarde, declara el colapso en el instante de la
     * averia, que es cuando el incumplimiento se vuelve seguro.
     */
    private static void reprogramarLlegadas(Map<Entrega, Integer> previas, Map<Entrega, Integer> nuevas,
                                            Map<Entrega, Vehiculo> portadoras, int instanteAveria,
                                            Vehiculo averiada, ResultadoSimulacion resultado) {
        for (Map.Entry<Entrega, Integer> previa : previas.entrySet()) {
            Entrega entrega = previa.getKey();
            int anterior = previa.getValue();
            boolean eraTarde = anterior > entrega.getHoraLimite();
            resultado.retirarMargenEntrega(entrega.getHoraLimite() - anterior, entrega.getCantidad());
            Integer nueva = nuevas.get(entrega);
            if (nueva == null) {
                resultado.sumarIncumplimientos(eraTarde ? -1 : 0);
                resultado.sumarEntregas(-1);
                continue;
            }
            resultado.registrarMargenEntrega(entrega.getHoraLimite() - nueva, entrega.getCantidad());
            boolean esTarde = nueva > entrega.getHoraLimite();
            if (eraTarde != esTarde) {
                resultado.sumarIncumplimientos(esTarde ? 1 : -1);
            }
            if (esTarde && !eraTarde) {
                declararTardia(entrega, nueva, instanteAveria, portadoras.getOrDefault(entrega, averiada), resultado);
            }
        }
    }

    private static void declararTardia(Entrega entrega, int llegada, int instanteAveria, Vehiculo vehiculo,
                                       ResultadoSimulacion resultado) {
        resultado.registrarColapso(ColapsoLogistico.porEntregaTardia(entrega.getIdPedido(), instanteAveria,
                entrega.getHoraLimite(), llegada, vehiculo));
        resultado.getDetalleIncumplimientos().add(String.format(
                "t=%d %s: averia, hora limite %d, llega en %d, tarde por %d min", instanteAveria, vehiculo,
                entrega.getHoraLimite(), llegada, llegada - entrega.getHoraLimite()));
    }

    private static void sumarRecorrido(Vehiculo vehiculo, int kilometros, ResultadoSimulacion resultado) {
        resultado.sumarDistancia(kilometros);
        resultado.sumarCosto(kilometros * vehiculo.getCostoPorKm());
    }

    private static int kilometros(UnidadEnTransito transito) {
        return transito.getTramos().stream().mapToInt(Tramo::getDistancia).sum();
    }

    /**
     * Despacha, por hora limite, cada entrega sin rescate en una unidad libre de un almacen con stock que la
     * lleve a tiempo, con producto nuevo: no pasa por la averiada. No despacha si llegaria tarde.
     *
     * @return entregas que ninguna unidad libre lleva a tiempo
     */
    private List<Entrega> despacharRespaldos(List<Entrega> entregas, int instante, List<UnidadEnTransito> enRuta,
                                             ResultadoSimulacion resultado) {
        List<Entrega> sinRespaldo = new ArrayList<>();
        for (Entrega entrega : entregas) {
            Pedido porcion = new Pedido(entrega.getIdPedido(), entrega.getDestino(), entrega.getCantidad(),
                    entrega.getInstanteRegistro(), entrega.getPlazo());
            if (despacharATiempo(porcion, instante, enRuta, resultado) == 0) {
                sinRespaldo.add(entrega);
            }
        }
        return sinRespaldo;
    }

    /**
     * Tipo 2 y 3: las entregas que no se trasvasaron ni salieron en respaldo vuelven a planificarse en el
     * siguiente ciclo. Reciben un identificador propio (negativo) para no chocar con los que el
     * fragmentador numera en cada ciclo. No se devuelve stock: la carga va con la unidad al central.
     */
    private List<Entrega> liberar(List<Entrega> entregas) {
        List<Entrega> liberadasAhora = new ArrayList<>();
        for (Entrega entrega : entregas) {
            liberadasAhora.add(new Entrega(siguienteIdLiberada--, entrega.getIdPedido(), entrega.getDestino(),
                    entrega.getCantidad(), entrega.getInstanteRegistro(), entrega.getPlazo()));
        }
        liberadas.addAll(liberadasAhora);
        return liberadasAhora;
    }

    /**
     * Programa los eventos que devuelven una unidad averiada a operar: tipo 1 solo su reincorporacion;
     * tipo 2 y 3, ademas, el traslado instantaneo al almacen central tras su permanencia en el sitio.
     */
    private void programarRecuperacion(Averia averia, Vehiculo vehiculo, List<EventoPosicion> traslados,
                                       List<EventoDisponible> disponibles) {
        if (averia.tieneTraslado()) {
            traslados.add(new EventoPosicion(vehiculo, averia.getInstanteTraslado(), almacenCentral()));
        }
        disponibles.add(new EventoDisponible(vehiculo, averia.getInstanteReincorporacion()));
    }

    /**
     * Aplica los eventos de averia cuyo instante ya llego: primero los traslados al almacen central y
     * luego las reincorporaciones. Una unidad que se reincorpora con su recorrido pendiente (tipo 1 en
     * ruta) vuelve a estar en ruta; las demas quedan disponibles donde estan.
     *
     * @param traslados   eventos de traslado pendientes (se consumen)
     * @param disponibles eventos de reincorporacion pendientes (se consumen)
     * @param enRuta      unidades en transito
     * @param instante    instante actual del reloj
     * @return unidades reincorporadas en este paso
     */
    List<Vehiculo> liberarAveriados(List<EventoPosicion> traslados, List<EventoDisponible> disponibles,
                                    List<UnidadEnTransito> enRuta, int instante) {
        Iterator<EventoPosicion> iteradorTraslados = traslados.iterator();
        while (iteradorTraslados.hasNext()) {
            EventoPosicion traslado = iteradorTraslados.next();
            if (traslado.instante() <= instante) {
                traslado.vehiculo().setPosicion(traslado.destino());
                iteradorTraslados.remove();
            }
        }
        List<Vehiculo> reincorporados = new ArrayList<>();
        Iterator<EventoDisponible> iteradorDisponibles = disponibles.iterator();
        while (iteradorDisponibles.hasNext()) {
            EventoDisponible disponible = iteradorDisponibles.next();
            if (disponible.instante() <= instante) {
                Vehiculo vehiculo = disponible.vehiculo();
                vehiculo.setEstado(buscarEnTransito(enRuta, vehiculo) != null
                        ? EstadoVehiculo.EN_RUTA : EstadoVehiculo.DISPONIBLE_EN_ALMACEN);
                reincorporados.add(vehiculo);
                iteradorDisponibles.remove();
            }
        }
        return reincorporados;
    }

    /**
     * @param idVehiculo identificador de la unidad a buscar
     * @return la unidad de la flota con ese identificador, o null si no existe
     */
    private Vehiculo buscarVehiculo(int idVehiculo) {
        for (Vehiculo vehiculo : flota) {
            if (vehiculo.getId() == idVehiculo) {
                return vehiculo;
            }
        }
        return null;
    }

    /**
     * @param enRuta   unidades en transito
     * @param vehiculo unidad a buscar
     * @return el registro en transito de esa unidad, o null si no esta en ruta
     */
    private UnidadEnTransito buscarEnTransito(List<UnidadEnTransito> enRuta, Vehiculo vehiculo) {
        for (UnidadEnTransito unidad : enRuta) {
            if (unidad.getVehiculo() == vehiculo) {
                return unidad;
            }
        }
        return null;
    }

    /**
     * @return el almacen central (el unico con inventario ilimitado)
     */
    private Almacen almacenCentral() {
        for (Almacen almacen : almacenes) {
            if (almacen.esIlimitado()) {
                return almacen;
            }
        }
        throw new IllegalStateException("No hay almacen central configurado");
    }

    /**
     * Libera las unidades cuyo instante de retorno ya paso, dejandolas
     * disponibles en su almacen de destino.
     *
     * @param enRuta   unidades en transito
     * @param instante instante actual del reloj
     * @return unidades liberadas en este paso
     */
    List<Vehiculo> liberarUnidades(List<UnidadEnTransito> enRuta, int instante) {
        List<Vehiculo> liberadas = new ArrayList<>();
        Iterator<UnidadEnTransito> iterador = enRuta.iterator();
        while (iterador.hasNext()) {
            UnidadEnTransito unidad = iterador.next();
            if (unidad.getLibreEn() <= instante) {
                unidad.getVehiculo().setEstado(EstadoVehiculo.DISPONIBLE_EN_ALMACEN);
                unidad.getVehiculo().setPosicion(unidad.getDestino());
                liberadas.add(unidad.getVehiculo());
                iterador.remove();
            }
        }
        return liberadas;
    }

    /**
     * Devuelve en vacio al almacen central las unidades libres que quedaron en un intermedio cuyo stock
     * ya no alcanza para llenarlas. Sin esto se quedaban quietas hasta la recarga de medianoche mientras
     * los pedidos de su zona esperaban. Se llama despues de despachar el plan, asi que solo mueve unidades
     * a las que el plan no dio ruta.
     *
     * @param enRuta    unidades en transito (se agregan las reposicionadas)
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     */
    void reposicionarVaradas(List<UnidadEnTransito> enRuta, int instante, ResultadoSimulacion resultado) {
        Almacen central = almacenCentral();
        EscenarioOperativo escenario = escenarioDirecto(instante);
        for (Almacen almacen : almacenes) {
            if (almacen.esIlimitado()) {
                continue;
            }
            for (Vehiculo vehiculo : varadasEn(almacen)) {
                reposicionar(vehiculo, almacen, central, escenario, enRuta, resultado);
            }
        }
    }

    /**
     * Reparte el stock del intermedio entre sus unidades libres de menor a mayor capacidad y devuelve las
     * que no alcanza a llenar. Salen primero las grandes porque son las mas rapidas: las que mejor
     * atienden la zona del intermedio desde el central.
     *
     * @param almacen almacen intermedio
     * @return unidades libres en el almacen que su stock ya no alcanza a llenar
     */
    private List<Vehiculo> varadasEn(Almacen almacen) {
        List<Vehiculo> enAlmacen = new ArrayList<>();
        for (Vehiculo vehiculo : flota) {
            if (vehiculo.estaDisponible() && vehiculo.getPosicion().getId() == almacen.getId()) {
                enAlmacen.add(vehiculo);
            }
        }
        enAlmacen.sort(Comparator.comparingInt(Vehiculo::getCapacidad));
        List<Vehiculo> varadas = new ArrayList<>();
        int restante = almacen.getStockDisponible();
        for (Vehiculo vehiculo : enAlmacen) {
            if (restante >= vehiculo.getCapacidad()) {
                restante -= vehiculo.getCapacidad();
            } else {
                varadas.add(vehiculo);
            }
        }
        return varadas;
    }

    /**
     * Pone a la unidad en camino al central, sin carga. No sale si los bloqueos no le dejan camino o si
     * la recarga de medianoche llega antes que ella al central: en ese caso le conviene esperar ahi.
     *
     * @param vehiculo  unidad varada
     * @param origen    intermedio en que esta
     * @param central   almacen central
     * @param escenario escenario con la malla vigente, en el instante de salida
     * @param enRuta    unidades en transito (se agrega la reposicionada)
     * @param resultado resultado agregado a actualizar
     */
    private void reposicionar(Vehiculo vehiculo, Almacen origen, Almacen central, EscenarioOperativo escenario,
                              List<UnidadEnTransito> enRuta, ResultadoSimulacion resultado) {
        int instante = escenario.getInstanteActual();
        int distancia = CalculadoraTiempos.distancia(escenario, origen.getUbicacion(), central.getUbicacion(),
                instante, vehiculo);
        if (!Malla.hayCamino(distancia)) {
            return;
        }
        Tramo viaje = CalculadoraTiempos.trazarViaje(escenario, vehiculo, origen.getUbicacion(),
                central.getUbicacion(), TipoTramo.RETORNO, instante);
        int proximaRecarga = (instante / MINUTOS_POR_DIA + 1) * MINUTOS_POR_DIA;
        if (viaje.getLlegada() >= proximaRecarga) {
            return;
        }
        Ruta ruta = new Ruta(vehiculo, origen);
        ruta.setDestino(central);
        vehiculo.setEstado(EstadoVehiculo.EN_RUTA);
        enRuta.add(new UnidadEnTransito(vehiculo, ruta, instante, viaje.getLlegada(), List.of(viaje)));
        resultado.registrarReposicionamiento(viaje.getDistancia());
        resultado.sumarCosto(viaje.getDistancia() * vehiculo.getCostoPorKm());
    }

    /**
     * Pone en el taller a las unidades ociosas con su mantenimiento preventivo vigente y en refrigerio a
     * las que tienen su ventana de refrigerio vigente (LE-024); las devuelve a disponible cuando termina.
     * El mantenimiento manda sobre el refrigerio. Solo toca unidades que estaban disponibles, en
     * refrigerio o en el taller: nunca una que este en ruta, averiada o fuera de turno, asi que una unidad
     * en ruta entra al taller cuando vuelve al almacen.
     *
     * @param instante instante actual del reloj
     */
    void actualizarEstadosPorTurno(int instante) {
        for (Vehiculo vehiculo : flota) {
            EstadoVehiculo estado = vehiculo.getEstado();
            if (estado == EstadoVehiculo.DISPONIBLE_EN_ALMACEN || estado == EstadoVehiculo.EN_REFRIGERIO
                    || estado == EstadoVehiculo.EN_MANTENIMIENTO) {
                if (enMantenimiento(vehiculo, instante)) {
                    vehiculo.setEstado(EstadoVehiculo.EN_MANTENIMIENTO);
                } else {
                    vehiculo.setEstado(CalendarioTurnos.enRefrigerio(vehiculo.getId(), instante)
                            ? EstadoVehiculo.EN_REFRIGERIO : EstadoVehiculo.DISPONIBLE_EN_ALMACEN);
                }
            }
        }
    }

    /**
     * Incorpora a la cola los pedidos cuyo instante de registro ya paso.
     *
     * @param porLlegar pedidos aun no registrados
     * @param cola      cola de pedidos por planificar
     * @param instante  instante actual del reloj
     * @return pedidos incorporados en este paso
     */
    List<Pedido> incorporarPedidos(Queue<Pedido> porLlegar, List<Pedido> cola, int instante) {
        List<Pedido> incorporados = new ArrayList<>();
        while (!porLlegar.isEmpty() && porLlegar.peek().getInstanteRegistro() <= instante) {
            Pedido pedido = porLlegar.poll();
            cola.add(pedido);
            incorporados.add(pedido);
        }
        return incorporados;
    }

    /**
     * Despacha de inmediato, fuera de la competencia de fitness del GA, los
     * pedidos urgentes (plazo corto) que llegaron a la cola en este ciclo. Para
     * una ventana de entrega tan ajustada, esperar a que el planificador
     * decida si conviene despacharlos consume una porcion demasiado grande de
     * su plazo; en cambio se les asigna la primera unidad libre con capacidad
     * suficiente, tal como haria el planificador si los priorizara siempre.
     *
     * @param cola      cola de pedidos por planificar (se depura lo despachado)
     * @param enRuta    unidades en transito (se agregan las despachadas)
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     * @return cantidad de unidades despachadas de forma directa en este ciclo
     */
    int despacharUrgentes(List<Pedido> cola, List<UnidadEnTransito> enRuta,
                                  int instante, ResultadoSimulacion resultado) {
        List<Pedido> urgentes = new ArrayList<>();
        for (Pedido pedido : cola) {
            if (pedido.getPlazo() <= plazoDespachoDirecto) {
                urgentes.add(pedido);
            }
        }
        urgentes.sort(Comparator.comparingInt(Pedido::getHoraLimite));
        int despachados = 0;
        for (Pedido pedido : urgentes) {
            int unidades = despacharPedidoDirecto(pedido, instante, enRuta, resultado);
            if (unidades > 0) {
                cola.remove(pedido);
                despachados += unidades;
            }
        }
        return despachados;
    }

    /**
     * Intenta despachar un pedido urgente. Si una sola unidad llega dentro del
     * plazo, se despacha en ella. Si ninguna llega a tiempo (o ninguna libre
     * tiene capacidad suficiente), se intenta repartir el pedido entre varias
     * unidades libres que lleguen todas dentro del plazo: un pedido de 9
     * paquetes solo cabe en un AUTO, la unidad lenta, pero dos motocicletas lo
     * entregan en menos de la mitad del tiempo. Si tampoco es posible, se
     * despacha en la unidad que llega antes, aunque sea tarde.
     *
     * Los pedidos que exceden la capacidad maxima de la flota no se manejan
     * aqui: quedan para la coordinacion multi-unidad del planificador.
     *
     * @param pedido    pedido urgente a despachar
     * @param instante  instante actual del reloj
     * @param enRuta    unidades en transito (se agregan las despachadas)
     * @param resultado resultado agregado a actualizar
     * @return cantidad de unidades despachadas; cero si el pedido no se despacho
     */
    private int despacharPedidoDirecto(Pedido pedido, int instante,
                                       List<UnidadEnTransito> enRuta, ResultadoSimulacion resultado) {
        if (pedido.getCantidad() > capacidadMaxima) {
            return 0;
        }
        int unidades = despacharATiempo(pedido, instante, enRuta, resultado);
        if (unidades > 0) {
            return unidades;
        }
        EscenarioOperativo escenario = escenarioDirecto(instante);
        Vehiculo vehiculo = buscarVehiculoDirecto(pedido, instante, escenario);
        if (vehiculo == null || !Malla.hayCamino(CalculadoraTiempos.distancia(escenario,
                vehiculo.getPosicion().getUbicacion(), pedido.getDestino(), instante, vehiculo))) {
            // Sin camino por los bloqueos vigentes no se despacha: el pedido espera en la cola.
            return 0;
        }
        despacharFragmento(pedido, vehiculo, pedido.getCantidad(), instante, escenario, enRuta, resultado);
        resultado.sumarEntregas(1);
        return 1;
    }

    /**
     * Despacha un pedido solo si llega dentro del plazo: en una unidad libre o, si ninguna sola llega,
     * repartido entre varias. Lo usan el despacho directo y el respaldo ante una averia.
     *
     * @param pedido    pedido (o porcion de pedido) a despachar
     * @param instante  instante actual del reloj
     * @param enRuta    unidades en transito (se agregan las despachadas)
     * @param resultado resultado agregado a actualizar
     * @return cantidad de unidades despachadas; cero si ninguna combinacion llega a tiempo
     */
    private int despacharATiempo(Pedido pedido, int instante, List<UnidadEnTransito> enRuta,
                                 ResultadoSimulacion resultado) {
        EscenarioOperativo escenario = escenarioDirecto(instante);
        Vehiculo vehiculo = buscarVehiculoDirecto(pedido, instante, escenario);
        if (vehiculo != null && estimarLlegada(vehiculo, pedido, instante, escenario) <= pedido.getHoraLimite()) {
            despacharFragmento(pedido, vehiculo, pedido.getCantidad(), instante, escenario, enRuta, resultado);
            resultado.sumarEntregas(1);
            return 1;
        }
        List<Vehiculo> reparto = buscarRepartoATiempo(pedido, instante, escenario);
        if (!reparto.isEmpty()) {
            despacharReparto(pedido, reparto, instante, escenario, enRuta, resultado);
        }
        return reparto.size();
    }

    /**
     * Busca un conjunto de unidades libres que, sumando capacidad, cubran el
     * pedido y lleguen todas dentro del plazo. Entre las que llegan a tiempo
     * toma primero las de mayor capacidad, para usar el menor numero de
     * unidades, y respeta el stock de cada almacen de salida.
     *
     * @param pedido    pedido urgente a repartir
     * @param instante  instante actual del reloj
     * @param escenario escenario con la malla vigente
     * @return unidades del reparto, o lista vacia si no se puede cubrir a tiempo
     */
    private List<Vehiculo> buscarRepartoATiempo(Pedido pedido, int instante, EscenarioOperativo escenario) {
        return buscarReparto(pedido, instante, escenario, Set.of(), new HashMap<>());
    }

    /**
     * Como {@link #buscarRepartoATiempo}, sin contar las unidades ya reservadas para otros pedidos ni el stock
     * que esos pedidos ya comprometieron.
     *
     * @param pedido      pedido a cubrir
     * @param instante    instante de salida supuesto
     * @param escenario   escenario con la malla vigente
     * @param reservadas  unidades libres que no se pueden usar
     * @param stockUsado  paquetes ya comprometidos por almacen; se actualiza con el reparto encontrado
     * @return unidades del reparto, o lista vacia si no se puede cubrir a tiempo
     */
    private List<Vehiculo> buscarReparto(Pedido pedido, int instante, EscenarioOperativo escenario,
                                         Set<Vehiculo> reservadas, Map<Integer, Integer> stockUsado) {
        Map<Vehiculo, Integer> llegadas = new IdentityHashMap<>();
        for (Vehiculo vehiculo : flota) {
            if (vehiculo.estaDisponible() && !reservadas.contains(vehiculo)) {
                int llegada = estimarLlegada(vehiculo, pedido, instante, escenario);
                if (llegada <= pedido.getHoraLimite()) {
                    llegadas.put(vehiculo, llegada);
                }
            }
        }
        List<Vehiculo> candidatas = new ArrayList<>(llegadas.keySet());
        candidatas.sort(Comparator.comparingInt(Vehiculo::getCapacidad).reversed()
                .thenComparingInt(llegadas::get).thenComparingInt(Vehiculo::getId));
        List<Vehiculo> reparto = new ArrayList<>();
        int restante = pedido.getCantidad();
        for (Vehiculo vehiculo : candidatas) {
            if (restante <= 0) {
                break;
            }
            Almacen origen = vehiculo.getPosicion();
            int carga = Math.min(restante, vehiculo.getCapacidad());
            int usado = stockUsado.getOrDefault(origen.getId(), 0);
            if (!origen.esIlimitado() && origen.getStockDisponible() - usado < carga) {
                continue;
            }
            stockUsado.put(origen.getId(), usado + carga);
            reparto.add(vehiculo);
            restante -= carga;
        }
        return restante <= 0 ? reparto : List.of();
    }

    /**
     * Despacha un pedido repartido: cada unidad lleva la mayor porcion que le
     * cabe. El pedido cuenta como una sola entrega en el resultado.
     *
     * @param pedido    pedido urgente repartido
     * @param reparto   unidades que lo transportan
     * @param instante  instante actual del reloj
     * @param escenario escenario con la malla vigente
     * @param enRuta    unidades en transito (se agregan las despachadas)
     * @param resultado resultado agregado a actualizar
     */
    private void despacharReparto(Pedido pedido, List<Vehiculo> reparto, int instante,
                                  EscenarioOperativo escenario, List<UnidadEnTransito> enRuta,
                                  ResultadoSimulacion resultado) {
        int restante = pedido.getCantidad();
        for (Vehiculo vehiculo : reparto) {
            int carga = Math.min(restante, vehiculo.getCapacidad());
            despacharFragmento(pedido, vehiculo, carga, instante, escenario, enRuta, resultado);
            restante -= carga;
        }
        resultado.sumarEntregas(1);
        resultado.registrarReparto();
    }

    /**
     * Despacha en una unidad una porcion de un pedido urgente.
     *
     * @param pedido    pedido de origen
     * @param vehiculo  unidad que transporta la porcion
     * @param cantidad  paquetes de la porcion
     * @param instante  instante actual del reloj
     * @param escenario escenario con la malla vigente
     * @param enRuta    unidades en transito (se agrega la despachada)
     * @param resultado resultado agregado a actualizar
     */
    private void despacharFragmento(Pedido pedido, Vehiculo vehiculo, int cantidad, int instante,
                                    EscenarioOperativo escenario, List<UnidadEnTransito> enRuta,
                                    ResultadoSimulacion resultado) {
        Entrega entrega = new Entrega(0, pedido.getId(), pedido.getDestino(), cantidad,
                pedido.getInstanteRegistro(), pedido.getPlazo());
        Ruta ruta = new Ruta(vehiculo, vehiculo.getPosicion());
        ruta.getSecuencia().add(entrega);
        ruta.setDestino(almacenDestinoDirecto(entrega.getDestino(), vehiculo, escenario));
        despacharRutaDirecta(ruta, instante, escenario, enRuta, resultado);
    }

    /**
     * Busca la unidad libre que mejor atiende un pedido urgente: entre las que
     * alcanzan a llegar dentro del plazo, la de menor capacidad suficiente
     * (para no gastar una unidad grande en una carga pequena); si ninguna
     * llega a tiempo, la que llega antes.
     *
     * La velocidad del tipo de unidad y la distancia desde su almacen pesan
     * mas que la capacidad: una bicicleta ociosa no sirve para un destino
     * lejano con plazo corto, aunque la carga le quepa de sobra.
     *
     * @param pedido    pedido a despachar
     * @param instante  instante actual del reloj
     * @param escenario escenario con la malla vigente, para estimar tiempos
     * @return unidad elegida, o null si ninguna califica
     */
    private Vehiculo buscarVehiculoDirecto(Pedido pedido, int instante, EscenarioOperativo escenario) {
        Vehiculo elegido = null;
        int llegadaElegida = Integer.MAX_VALUE;
        for (Vehiculo vehiculo : flota) {
            if (!puedeAtender(vehiculo, pedido)) {
                continue;
            }
            int llegada = estimarLlegada(vehiculo, pedido, instante, escenario);
            if (superaAlCandidato(vehiculo, llegada, elegido, llegadaElegida, pedido.getHoraLimite())) {
                elegido = vehiculo;
                llegadaElegida = llegada;
            }
        }
        return elegido;
    }

    /**
     * Indica si una unidad esta libre y puede transportar el pedido desde su
     * almacen actual.
     *
     * @param vehiculo unidad a evaluar
     * @param pedido   pedido a despachar
     * @return verdadero si la unidad puede atender el pedido
     */
    private boolean puedeAtender(Vehiculo vehiculo, Pedido pedido) {
        return vehiculo.estaDisponible()
                && vehiculo.getCapacidad() >= pedido.getCantidad()
                && (vehiculo.getPosicion().esIlimitado()
                        || vehiculo.getPosicion().tieneStock(pedido.getCantidad()));
    }

    /**
     * Estima el instante de llegada de una unidad al destino del pedido,
     * saliendo de su almacen actual en el instante indicado. Incluye la pausa
     * de refrigerio si cae durante el viaje, igual que el recorrido real; sin
     * ella el despacho directo elegia unidades que parecian llegar a tiempo y
     * llegaban tarde por la hora de refrigerio.
     *
     * @param vehiculo  unidad a evaluar
     * @param pedido    pedido a despachar
     * @param instante  instante de salida
     * @param escenario escenario con la malla vigente
     * @return instante absoluto estimado de llegada
     */
    private int estimarLlegada(Vehiculo vehiculo, Pedido pedido, int instante,
                               EscenarioOperativo escenario) {
        int tramo = CalculadoraTiempos.distancia(escenario,
                vehiculo.getPosicion().getUbicacion(), pedido.getDestino(), instante, vehiculo);
        return CalendarioTurnos.avanzarConPausa(vehiculo.getId(), instante,
                CalculadoraTiempos.minutosDeViaje(tramo, vehiculo));
    }

    /**
     * Compara un candidato contra el mejor encontrado hasta ahora: primero
     * prima llegar dentro del plazo, luego no desperdiciar capacidad y, si
     * ninguno llega a tiempo, llegar lo antes posible.
     *
     * @param vehiculo       candidato a evaluar
     * @param llegada        llegada estimada del candidato
     * @param elegido        mejor candidato hasta ahora, o null
     * @param llegadaElegida llegada estimada del mejor candidato
     * @param horaLimite     hora limite del pedido
     * @return verdadero si el candidato es mejor que el actual
     */
    private boolean superaAlCandidato(Vehiculo vehiculo, int llegada, Vehiculo elegido,
                                      int llegadaElegida, int horaLimite) {
        if (elegido == null) {
            return true;
        }
        boolean aTiempo = llegada <= horaLimite;
        if (aTiempo != (llegadaElegida <= horaLimite)) {
            return aTiempo;
        }
        if (aTiempo) {
            return vehiculo.getCapacidad() < elegido.getCapacidad();
        }
        return llegada < llegadaElegida;
    }

    /**
     * Construye el escenario minimo que necesita un despacho directo: sin
     * entregas ni flota, solo los almacenes y la malla con bloqueos vigentes
     * para calcular distancias y tiempos.
     *
     * @param instante instante actual del reloj
     * @return escenario operativo para calculos de despacho directo
     */
    private EscenarioOperativo escenarioDirecto(int instante) {
        return new EscenarioOperativo(almacenes, List.of(), List.of(),
                instante, plazoMaximo, malla, tiempoServicio);
    }

    /**
     * Elige el almacen de retorno para un despacho directo: el mas cercano que
     * puede recibir a la unidad, con el stock vigente (sin descuentos de este
     * ciclo), igual que el reparador.
     *
     * @param destino   nodo de entrega de la ruta
     * @param vehiculo  unidad que vuelve
     * @param escenario escenario con los almacenes y la malla vigente
     * @return almacen de retorno valido
     */
    private Almacen almacenDestinoDirecto(Nodo destino, Vehiculo vehiculo, EscenarioOperativo escenario) {
        Map<Integer, Integer> stock = InventarioProyectado.calcular(new SolucionRuteo(), escenario);
        return new Reparador(escenario).almacenValido(destino, stock, vehiculo.getCapacidad());
    }

    /**
     * Despacha una ruta de un solo pedido urgente, registrando distancia,
     * incumplimientos y uso de flota como lo haria el despacho regular. Las
     * entregas las cuenta quien la invoca, para que un pedido repartido en
     * varias unidades cuente una sola vez.
     *
     * @param ruta      ruta a despachar
     * @param instante  instante actual del reloj
     * @param escenario escenario con la malla vigente
     * @param enRuta    unidades en transito (se agrega la despachada)
     * @param resultado resultado agregado a actualizar
     */
    private void despacharRutaDirecta(Ruta ruta, int instante, EscenarioOperativo escenario,
                                      List<UnidadEnTransito> enRuta, ResultadoSimulacion resultado) {
        int[] recorrido = CalculadoraTiempos.recorrer(escenario, ruta, instante);
        resultado.registrarUso(ruta.getVehiculo().getTipo().name());
        resultado.sumarDistancia(recorrido[CalculadoraTiempos.INDICE_DISTANCIA]);
        registrarSalida(ruta, recorrido[CalculadoraTiempos.INDICE_DISTANCIA], resultado);
        resultado.sumarIncumplimientos(recorrido[CalculadoraTiempos.INDICE_INCUMPLIMIENTOS]);
        registrarMargenes(escenario, ruta, instante, resultado);
        if (recorrido[CalculadoraTiempos.INDICE_INCUMPLIMIENTOS] > 0) {
            registrarDetalle(escenario, ruta, instante, resultado);
        }
        ponerEnTransito(ruta, escenario, instante, recorrido[CalculadoraTiempos.INDICE_FIN], enRuta);
    }

    /**
     * Marca la unidad de una ruta como en ruta y la registra en transito con los
     * tramos que va a recorrer, para que se pueda seguir su posicion.
     *
     * @param ruta      ruta despachada
     * @param escenario escenario con la malla vigente
     * @param salida    instante de salida
     * @param libreEn   instante en que la unidad termina la ruta
     * @param enRuta    unidades en transito (se agrega la despachada)
     */
    private void ponerEnTransito(Ruta ruta, EscenarioOperativo escenario, int salida, int libreEn,
                                 List<UnidadEnTransito> enRuta) {
        ruta.getVehiculo().setEstado(EstadoVehiculo.EN_RUTA);
        enRuta.add(new UnidadEnTransito(ruta.getVehiculo(), ruta, salida, libreEn,
                CalculadoraTiempos.trazar(escenario, ruta, salida)));
    }

    /**
     * Recorre la ruta despachada y registra el margen de cada entrega respecto
     * de su hora limite. Alimenta el retraso y la holgura promedio que usa la
     * calibracion de la funcion objetivo, que necesita medir el margen por
     * entrega y no solo contar las que incumplen.
     *
     * @param escenario escenario con la malla vigente
     * @param ruta      ruta despachada
     * @param salida    instante de salida de la ruta
     * @param resultado resultado agregado a actualizar
     */
    private void registrarMargenes(EscenarioOperativo escenario, Ruta ruta, int salida,
                                   ResultadoSimulacion resultado) {
        int reloj = salida;
        int idVehiculo = ruta.getVehiculo().getId();
        TrayectoUnidad trayecto = new TrayectoUnidad(escenario, ruta.getVehiculo(), ruta.getOrigen().getUbicacion());
        for (Entrega entrega : ruta.getSecuencia()) {
            int tramo = trayecto.viajarA(entrega.getDestino(), reloj);
            reloj = CalendarioTurnos.avanzarConPausa(idVehiculo, reloj,
                    CalculadoraTiempos.minutosDeViaje(tramo, ruta.getVehiculo()));
            resultado.registrarMargenEntrega(entrega.getHoraLimite() - reloj, entrega.getCantidad());
            reloj = CalendarioTurnos.avanzarConPausa(idVehiculo, reloj, escenario.getTiempoServicio());
            trayecto.salirEn(reloj);
        }
    }

    /**
     * Punto de disparo de la planificacion: lo invoca tanto el paso periodico
     * como el paso que dispara un evento (pedido o averia en vivo).
     *
     * @param cola     cola de pedidos por planificar
     * @param instante instante actual del reloj
     * @return plan de rutas producido por el planificador
     */
    public SolucionRuteo replanificar(List<Pedido> cola, int instante) {
        EscenarioOperativo escenario = construirEscenario(cola, instante);
        AlgoritmoMetaheuristico planificador = fabricaAlgoritmo.apply(semilla + instante);
        return planificador.planificar(escenario);
    }

    /**
     * Despacha las rutas del plan: cada unidad sale de inmediato y queda en
     * transito hasta que termina su ruta.
     *
     * @param plan             plan a despachar
     * @param cola             cola de pedidos (se depura la parte despachada)
     * @param enRuta           unidades en transito (se agregan las despachadas)
     * @param instante         instante actual del reloj
     * @param resultado        resultado agregado a actualizar
     * @param unidadesUrgentes unidades ya despachadas este ciclo por despacho directo
     */
    void despachar(SolucionRuteo plan, List<Pedido> cola, List<UnidadEnTransito> enRuta,
                           int instante, ResultadoSimulacion resultado, int unidadesUrgentes) {
        Map<Integer, Integer> despachadoPorPedido = new HashMap<>();
        int enUso = unidadesUrgentes;
        EscenarioOperativo escenario = construirEscenario(cola, instante);
        for (Ruta ruta : plan.getRutas()) {
            filtroDespacho.retener(ruta, escenario, instante);
            if (ruta.getSecuencia().isEmpty()) {
                continue;
            }
            enUso++;
            despacharRutaDelPlan(ruta, escenario, instante, enRuta, resultado);
            for (Entrega entrega : ruta.getSecuencia()) {
                // Las liberadas por averia no estan en la cola: su pedido ya salio de ella.
                if (entrega.getId() > PRIMER_ID_LIBERADA) {
                    despachadoPorPedido.merge(entrega.getIdPedido(), entrega.getCantidad(), Integer::sum);
                }
            }
            liberadas.removeAll(ruta.getSecuencia());
        }
        descontarDeLaCola(cola, despachadoPorPedido);
        enUso += rescatarEnUltimaOportunidad(cola, enRuta, instante, resultado);
        resultado.actualizarPico(enUso);
    }

    /**
     * Pone en marcha una ruta del plan y registra su distancia, costo, margenes e incumplimientos.
     *
     * @param ruta      ruta a despachar, con al menos una entrega
     * @param escenario escenario del ciclo
     * @param instante  instante de salida
     * @param enRuta    unidades en transito (se agrega la despachada)
     * @param resultado resultado agregado a actualizar
     */
    private void despacharRutaDelPlan(Ruta ruta, EscenarioOperativo escenario, int instante,
                                      List<UnidadEnTransito> enRuta, ResultadoSimulacion resultado) {
        resultado.registrarUso(ruta.getVehiculo().getTipo().name());
        int[] recorrido = CalculadoraTiempos.recorrer(escenario, ruta, instante);
        resultado.sumarDistancia(recorrido[CalculadoraTiempos.INDICE_DISTANCIA]);
        registrarSalida(ruta, recorrido[CalculadoraTiempos.INDICE_DISTANCIA], resultado);
        resultado.sumarIncumplimientos(recorrido[CalculadoraTiempos.INDICE_INCUMPLIMIENTOS]);
        registrarMargenes(escenario, ruta, instante, resultado);
        if (recorrido[CalculadoraTiempos.INDICE_INCUMPLIMIENTOS] > 0) {
            registrarDetalle(escenario, ruta, instante, resultado);
        }
        resultado.sumarEntregas(ruta.getSecuencia().size());
        ponerEnTransito(ruta, escenario, instante, recorrido[CalculadoraTiempos.INDICE_FIN], enRuta);
    }

    /**
     * Depura la cola con lo que salio en este ciclo. Un pedido deja la cola solo cuando se despacho su
     * cantidad completa; si salio una parte (una porcion de un pedido fragmentado, o lo que quedo tras
     * retener una entrega), sigue en la cola por la cantidad que falta. Antes el pedido salia de la
     * cola con cualquier porcion despachada y el resto no se entregaba nunca.
     *
     * @param cola                cola de pedidos; se modifica en el lugar
     * @param despachadoPorPedido paquetes despachados en este ciclo, por id de pedido
     */
    private void descontarDeLaCola(List<Pedido> cola, Map<Integer, Integer> despachadoPorPedido) {
        ListIterator<Pedido> iterador = cola.listIterator();
        while (iterador.hasNext()) {
            Pedido pedido = iterador.next();
            int despachado = despachadoPorPedido.getOrDefault(pedido.getId(), 0);
            if (despachado >= pedido.getCantidad()) {
                iterador.remove();
            } else if (despachado > 0) {
                iterador.set(new Pedido(pedido.getId(), pedido.getDestino(), pedido.getCantidad() - despachado,
                        pedido.getInstanteRegistro(), pedido.getPlazo(), pedido.getCliente()));
            }
        }
    }

    /**
     * Despacha, fuera del plan, los pedidos que siguen en la cola y estan en su ultima oportunidad: las
     * unidades que quedaron libres todavia los entregan a tiempo saliendo ahora (una sola, o varias
     * repartiendose la carga), pero ya no si esperan al ciclo siguiente.
     *
     * Cubre el caso que el plan no resuelve: un pedido de 9 o 10 paquetes solo cabe en un auto, y con
     * todos los autos en ruta se queda en la cola hasta vencer aunque haya motocicletas y bicicletas
     * libres que, entre varias, lo entregan dentro del plazo (entregas parciales, LE-009).
     *
     * @param cola      cola de pedidos tras el despacho del plan; se depura lo rescatado
     * @param enRuta    unidades en transito (se agregan las despachadas)
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     * @return cantidad de unidades despachadas por el rescate
     */
    private int rescatarEnUltimaOportunidad(List<Pedido> cola, List<UnidadEnTransito> enRuta, int instante,
                                            ResultadoSimulacion resultado) {
        List<Pedido> porVencimiento = new ArrayList<>(cola);
        porVencimiento.sort(Comparator.comparingInt(Pedido::getHoraLimite));
        int unidades = 0;
        for (Pedido pedido : porVencimiento) {
            if (hayDespachoATiempo(pedido, instante + saMinutos)) {
                continue;
            }
            int despachadas = despacharATiempo(pedido, instante, enRuta, resultado);
            if (despachadas > 0) {
                cola.remove(pedido);
                unidades += despachadas;
            }
        }
        return unidades;
    }

    /**
     * Vuelve a trazar, desde su posicion, las unidades en transito cuyo camino pendiente pasa por un bloqueo
     * registrado en vivo. Las rutas se trazan con los bloqueos que la malla conoce al despachar, asi que una
     * unidad ya en camino no veria un bloqueo que llega despues. Se conservan la secuencia de entregas y el
     * almacen de destino: solo cambian el camino y, con el, las llegadas. Una unidad que acondiciona una entrega
     * la termina antes. No se tocan las averiadas, las que van a un trasbordo o trasvase, ni las que no tendrian
     * camino con el bloqueo.
     *
     * @param nuevos    bloqueos registrados desde el paso anterior; ya estan en la malla
     * @param enRuta    unidades en transito; se reemplaza el recorrido de las re-trazadas
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     * @return recorridos nuevos de las unidades re-trazadas
     */
    List<UnidadEnTransito> retrazarPorBloqueos(List<Bloqueo> nuevos, List<UnidadEnTransito> enRuta, int instante,
                                               ResultadoSimulacion resultado) {
        List<UnidadEnTransito> retrazadas = new ArrayList<>();
        for (UnidadEnTransito transito : List.copyOf(enRuta)) {
            int inicio = inicioRetrazado(transito, instante);
            if (!puedeRetrazarse(transito, inicio) || !cruzaBloqueo(transito, inicio, nuevos)) {
                continue;
            }
            UnidadEnTransito nuevo = retrazar(transito, inicio);
            if (nuevo == null) {
                continue;
            }
            Map<Entrega, Integer> previas = llegadasPendientes(transito, inicio);
            Map<Entrega, Integer> nuevas = new IdentityHashMap<>();
            Map<Entrega, Vehiculo> portadoras = new IdentityHashMap<>();
            reemplazar(transito, nuevo, enRuta, nuevas, portadoras, resultado);
            reprogramarLlegadas(previas, nuevas, portadoras, instante, transito.getVehiculo(), resultado);
            retrazadas.add(nuevo);
        }
        return retrazadas;
    }

    private static int inicioRetrazado(UnidadEnTransito transito, int instante) {
        int inicio = Math.max(instante, transito.getSalida());
        return transito.tramoEnCurso(inicio).filter(tramo -> tramo.getTipo() == TipoTramo.SERVICIO)
                .map(Tramo::getLlegada).orElse(inicio);
    }

    private static boolean puedeRetrazarse(UnidadEnTransito transito, int inicio) {
        EstadoVehiculo estado = transito.getVehiculo().getEstado();
        if (estado == EstadoVehiculo.AVERIADA || estado == EstadoVehiculo.EN_MANTENIMIENTO
                || transito.getDestino() == null || transito.getLibreEn() <= inicio) {
            return false;
        }
        return transito.getTramos().stream().noneMatch(tramo -> tramo.getLlegada() > inicio
                && (tramo.getTipo() == TipoTramo.AVERIA || tramo.getTipo() == TipoTramo.VIAJE_A_TRASBORDO
                        || tramo.getTipo() == TipoTramo.TRASVASE));
    }

    /** Algun tramo pendiente pisa un nodo de un bloqueo nuevo mientras ese bloqueo esta vigente. */
    private static boolean cruzaBloqueo(UnidadEnTransito transito, int inicio, List<Bloqueo> nuevos) {
        for (Tramo tramo : transito.getTramos()) {
            if (tramo.getLlegada() <= inicio || tramo.getDistancia() == 0) {
                continue;
            }
            int desde = Math.max(inicio, tramo.getSalida());
            Set<Long> nodos = null;
            for (Bloqueo bloqueo : nuevos) {
                if (bloqueo.getInstanteInicio() > tramo.getLlegada() || bloqueo.getInstanteFin() < desde) {
                    continue;
                }
                nodos = nodos == null ? nodosDelCamino(tramo.getCamino()) : nodos;
                if (!Collections.disjoint(nodos, bloqueo.getNodosBloqueados())) {
                    return true;
                }
            }
        }
        return false;
    }

    /** El camino de un tramo guarda solo sus vertices; se expande a cada nodo por el que pasa. */
    private static Set<Long> nodosDelCamino(List<Nodo> vertices) {
        Set<Long> nodos = new HashSet<>();
        for (int i = 0; i < vertices.size(); i++) {
            Nodo actual = vertices.get(i);
            Nodo siguiente = i + 1 < vertices.size() ? vertices.get(i + 1) : actual;
            nodos.addAll(Malla.nodosDeTramo(actual.getX(), actual.getY(), siguiente.getX(), siguiente.getY()));
        }
        return nodos;
    }

    /** Lo ya recorrido hasta el punto y, desde ahi, las mismas entregas y el mismo almacen por la malla vigente. */
    private UnidadEnTransito retrazar(UnidadEnTransito transito, int inicio) {
        Vehiculo vehiculo = transito.getVehiculo();
        List<Entrega> pendientes = transito.cortarEn(inicio).entregasPendientes();
        List<Tramo> resto = CalculadoraTiempos.trazarDesde(escenarioDirecto(inicio), vehiculo,
                transito.ubicacionEn(inicio), pendientes, transito.getDestino().getUbicacion(), inicio);
        if (resto.stream().anyMatch(tramo -> !Malla.hayCamino(tramo.getDistancia()))) {
            return null;
        }
        List<Tramo> tramos = transito.tramosHasta(inicio);
        tramos.addAll(resto);
        return new UnidadEnTransito(vehiculo, transito.getRuta(), transito.getSalida(),
                tramos.get(tramos.size() - 1).getLlegada(), tramos);
    }

    /**
     * Desvia unidades en ruta hacia los pedidos de la cola que las unidades libres ya no alcanzan a entregar a
     * tiempo saliendo en el ciclo siguiente ({@link #pedidosEnRiesgo}). Se llama despues de despachar el plan,
     * asi que solo atiende lo que el plan y el rescate dejaron. Recorre esos pedidos por hora limite: el mas
     * critico elige primero. Cada unidad se desvia a lo sumo una vez por paso.
     *
     * @param cola      cola de pedidos tras el despacho; se retiran los pedidos cubiertos
     * @param enRuta    unidades en transito; se reemplaza el recorrido de las desviadas
     * @param instante  instante actual del reloj
     * @param resultado resultado agregado a actualizar
     * @return desvios aplicados, uno por unidad desviada
     */
    List<Desvio> desviarEnRuta(List<Pedido> cola, List<UnidadEnTransito> enRuta, int instante,
                               ResultadoSimulacion resultado) {
        if (!desvioEnRuta || cola.isEmpty() || enRuta.isEmpty()) {
            return List.of();
        }
        List<Pedido> enRiesgo = pedidosEnRiesgo(cola, instante);
        if (enRiesgo.isEmpty()) {
            return List.of();
        }
        GestorDesvio gestor = new GestorDesvio(escenarioDirecto(instante), saMinutos);
        Set<Vehiculo> desviadas = Collections.newSetFromMap(new IdentityHashMap<>());
        List<Desvio> desvios = new ArrayList<>();
        for (Pedido pedido : enRiesgo) {
            List<GestorDesvio.Plan> planes = gestor.cubrir(pedido, enRuta, desviadas);
            for (GestorDesvio.Plan plan : planes) {
                desvios.add(aplicarDesvio(plan, instante, enRuta, resultado));
                desviadas.add(plan.nuevo().getVehiculo());
            }
            if (!planes.isEmpty()) {
                resultado.sumarEntregas(1);
                resultado.registrarDesvio(planes.size());
                cola.remove(pedido);
            }
        }
        return desvios;
    }

    /**
     * Pedidos de la cola que la flota libre no cubre a tiempo saliendo en el ciclo siguiente. La flota libre se
     * reparte entre todos: recorriendo la cola por hora limite, cada pedido reserva las unidades libres que lo
     * cubren (de mayor capacidad primero, con el stock de cada almacen) y el siguiente solo cuenta con las que
     * quedan. Evaluar cada pedido contra toda la flota libre, como el rescate, hacia que las mismas motocicletas
     * parecieran cubrir a todos los pedidos urgentes a la vez y nadie se desviara.
     *
     * @param cola     cola de pedidos
     * @param instante instante actual del reloj
     * @return pedidos sin cobertura de la flota libre, por hora limite
     */
    private List<Pedido> pedidosEnRiesgo(List<Pedido> cola, int instante) {
        int salida = instante + saMinutos;
        EscenarioOperativo escenario = escenarioDirecto(salida);
        Set<Vehiculo> reservadas = Collections.newSetFromMap(new IdentityHashMap<>());
        Map<Integer, Integer> stockReservado = new HashMap<>();
        List<Pedido> porVencimiento = new ArrayList<>(cola);
        porVencimiento.sort(Comparator.comparingInt(Pedido::getHoraLimite));
        List<Pedido> enRiesgo = new ArrayList<>();
        for (Pedido pedido : porVencimiento) {
            if (pedido.getHoraLimite() <= instante) {
                continue;
            }
            Map<Integer, Integer> stockUsado = new HashMap<>(stockReservado);
            List<Vehiculo> cobertura = buscarReparto(pedido, salida, escenario, reservadas, stockUsado);
            if (cobertura.isEmpty()) {
                enRiesgo.add(pedido);
            } else {
                reservadas.addAll(cobertura);
                stockReservado = stockUsado;
            }
        }
        return enRiesgo;
    }

    /**
     * Reemplaza el recorrido de la unidad desviada y ajusta las metricas: kilometros y costo por la diferencia
     * de recorrido, la nueva llegada de lo que se queda a bordo, el margen de la porcion tomada y el retiro de
     * las cedidas, que vuelven a planificarse y se cuentan de nuevo al salir. No se toca el stock: la porcion
     * tomada sale de la carga a bordo, ya descontada, y las cedidas se descuentan al salir con producto nuevo.
     */
    private Desvio aplicarDesvio(GestorDesvio.Plan plan, int instante, List<UnidadEnTransito> enRuta,
                                 ResultadoSimulacion resultado) {
        Vehiculo vehiculo = plan.nuevo().getVehiculo();
        Map<Entrega, Integer> previas = llegadasPendientes(plan.anterior(), plan.inicio());
        Map<Entrega, Integer> nuevas = new IdentityHashMap<>();
        Map<Entrega, Vehiculo> portadoras = new IdentityHashMap<>();
        reemplazar(plan.anterior(), plan.nuevo(), enRuta, nuevas, portadoras, resultado);
        reprogramarLlegadas(previas, nuevas, portadoras, instante, vehiculo, resultado);
        Entrega tomada = plan.tomada();
        resultado.registrarMargenEntrega(tomada.getHoraLimite() - nuevas.get(tomada), tomada.getCantidad());
        return new Desvio(instante, plan.nuevo(), tomada, liberar(plan.cedidas()));
    }

    /**
     * Indica si las unidades libres en este momento entregarian el pedido dentro del plazo saliendo en
     * el instante dado, en una sola unidad o repartido entre varias.
     *
     * @param pedido pedido a evaluar
     * @param salida instante de salida supuesto
     * @return verdadero si alguna combinacion de unidades libres llega a tiempo
     */
    private boolean hayDespachoATiempo(Pedido pedido, int salida) {
        EscenarioOperativo escenario = escenarioDirecto(salida);
        Vehiculo vehiculo = buscarVehiculoDirecto(pedido, salida, escenario);
        if (vehiculo != null && estimarLlegada(vehiculo, pedido, salida, escenario) <= pedido.getHoraLimite()) {
            return true;
        }
        return !buscarRepartoATiempo(pedido, salida, escenario).isEmpty();
    }

    /**
     * Construye el escenario operativo con la cola actual y las unidades libres.
     *
     * @param cola     cola de pedidos por planificar
     * @param instante instante actual del reloj
     * @return escenario operativo del ciclo
     */
    private EscenarioOperativo construirEscenario(List<Pedido> cola, int instante) {
        List<Vehiculo> libres = new ArrayList<>();
        for (Vehiculo vehiculo : flota) {
            if (vehiculo.estaDisponible()) {
                libres.add(vehiculo);
            }
        }
        List<Entrega> entregas = Fragmentador.fragmentar(cola, capacidadMaxima);
        entregas.addAll(liberadas);
        return new EscenarioOperativo(almacenes, libres, entregas, instante,
                plazoMaximo, malla, tiempoServicio);
    }

    /**
     * Registra el detalle de los incumplimientos de una ruta para el informe y
     * declara el colapso con la primera entrega tardia. Recorre la ruta igual
     * que {@link CalculadoraTiempos#recorrer}, asi que encuentra las mismas
     * entregas que esta conto como incumplidas.
     *
     * @param escenario escenario operativo
     * @param ruta      ruta con incumplimientos
     * @param salida    instante de salida de la ruta
     * @param resultado resultado agregado a actualizar
     */
    private void registrarDetalle(EscenarioOperativo escenario, Ruta ruta, int salida,
                                  ResultadoSimulacion resultado) {
        int reloj = salida;
        int idVehiculo = ruta.getVehiculo().getId();
        TrayectoUnidad trayecto = new TrayectoUnidad(escenario, ruta.getVehiculo(), ruta.getOrigen().getUbicacion());
        for (Entrega entrega : ruta.getSecuencia()) {
            int tramo = trayecto.viajarA(entrega.getDestino(), reloj);
            reloj = CalendarioTurnos.avanzarConPausa(idVehiculo, reloj,
                    CalculadoraTiempos.minutosDeViaje(tramo, ruta.getVehiculo()));
            int holgura = entrega.getHoraLimite() - reloj;
            if (holgura < 0) {
                resultado.registrarColapso(ColapsoLogistico.porEntregaTardia(entrega.getIdPedido(), salida,
                        entrega.getHoraLimite(), reloj, ruta.getVehiculo()));
                resultado.getDetalleIncumplimientos().add(String.format(
                        "t=%d (dia %d) %s: hora limite %d, llega en %d, tarde por %d min",
                        salida, salida / 1440 + 1, ruta.getVehiculo().getTipo(),
                        entrega.getHoraLimite(), reloj, -holgura));
            }
            reloj = CalendarioTurnos.avanzarConPausa(idVehiculo, reloj, escenario.getTiempoServicio());
            trayecto.salirEn(reloj);
        }
    }
}
