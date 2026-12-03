package pe.pucp.paqtracker.util;

import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.IntUnaryOperator;

/**
 * Malla ortogonal de la ciudad. Calcula la distancia entre dos nodos teniendo
 * en cuenta los bloqueos. Sin bloqueos que corten el paso, la distancia es la
 * de Manhattan; cuando un bloqueo interrumpe el camino directo, se calcula el
 * camino mas corto real mediante una busqueda en amplitud sobre los nodos
 * transitables.
 *
 * Los bloqueos se conocen de antemano, asi que cuando se sabe que unidad
 * recorre el tramo cada nodo se evalua en el minuto en que la unidad llegaria
 * a el: un bloqueo que empieza a mitad del viaje se rodea y uno que termina
 * antes de que la unidad llegue no la desvia.
 *
 * El conjunto de nodos bloqueados solo cambia cuando un bloqueo empieza o
 * termina, de modo que la linea de tiempo se parte en tramos y el conjunto de
 * cada tramo se calcula una sola vez y se reutiliza. Sin esa cache, cada
 * consulta de distancia recorria la lista completa de bloqueos del horizonte:
 * en una corrida de un anio eran 7246 bloqueos recorridos por consulta para
 * descubrir que solo uno estaba vigente, y el planificador hace millones de
 * consultas por ciclo.
 *
 * Por la misma razon, la distancia de cada tramo recorrido por una unidad se
 * guarda en un {@link MemoDistancias} y la busqueda en amplitud consulta los
 * bloqueos en una mascara de bits por tramo de tiempo. Ninguna de las dos
 * cosas cambia el valor devuelto.
 *
 * La malla no es segura entre hilos: pertenece a una sola ejecucion.
 */
public final class Malla {

    /**
     * Distancia que se devuelve cuando los bloqueos no dejan ningun camino entre dos nodos. Es mucho
     * mayor que cualquier recorrido real de la malla, para que el tramo salga siempre penalizado, y lo
     * bastante chica para que los minutos de viaje de una ruta entera no desborden un entero: con el
     * valor anterior (Integer.MAX_VALUE / 4) el reloj de la ruta se volvia negativo.
     */
    public static final int DISTANCIA_SIN_CAMINO = 1_000_000;

    /** Bits de un long, para ubicar un nodo dentro de la mascara de bloqueados. */
    private static final int DESPLAZAMIENTO_PALABRA = 6;
    private static final int MASCARA_BIT = Long.SIZE - 1;

    /** Filas del indice lineal de nodos (x * ALTO_INDICE + y) usado al reconstruir caminos. */
    private static final int ALTO_INDICE = ConfiguracionDominio.MALLA_ALTO + 1;
    private static final int TOTAL_NODOS = (ConfiguracionDominio.MALLA_ANCHO + 1) * ALTO_INDICE;
    private static final int NO_VISITADO = -2;
    private static final int RAIZ = -1;

    /** Indice de entrada que no restringe por donde sale la unidad del origen. */
    private static final int SIN_ENTRADA = -1;
    private static final int[][] DIRECCIONES = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    /** Posiciones de las mascaras de la busqueda: bloqueados al llegar al vecino y mientras espera en el nodo. */
    private static final int MASCARA_PASO = 0;
    private static final int MASCARA_ESPERA = 1;

    private final List<Bloqueo> bloqueos;

    /** Instantes en que el conjunto de bloqueos vigentes cambia, ordenados. */
    private int[] cambios;

    /** Conjunto de nodos bloqueados de cada tramo, calculado al pedirlo. */
    private final Map<Integer, Set<Long>> cachePorTramo;

    /** Los mismos nodos bloqueados de cada tramo, como mascara de bits sobre el indice lineal. */
    private final Map<Integer, long[]> mascaraPorTramo;

    /** Mascara compartida de los instantes sin bloqueos; nunca se modifica. */
    private final long[] sinBloqueos;

    /** Distancias ya calculadas de los tramos recorridos por una unidad. */
    private MemoDistancias memo;

    /**
     * @param bloqueos lista de bloqueos programados que afectan la malla
     */
    public Malla(List<Bloqueo> bloqueos) {
        this.bloqueos = new ArrayList<>(bloqueos);
        this.cambios = calcularCambios(this.bloqueos);
        this.cachePorTramo = new HashMap<>();
        this.mascaraPorTramo = new HashMap<>();
        this.sinBloqueos = nuevaMascara();
        this.memo = new MemoDistancias();
    }

    /**
     * Suma bloqueos programados a los que ya tiene la malla, por ejemplo los del siguiente tramo de una
     * simulacion que no tiene horizonte fijo. Los bloqueos existentes conservan su posicion en
     * {@link #getBloqueos()}; los nuevos van al final. Las caches se descartan, porque los tramos de
     * tiempo cambian.
     *
     * @param nuevos bloqueos a agregar
     */
    public void agregarBloqueos(List<Bloqueo> nuevos) {
        if (nuevos.isEmpty()) {
            return;
        }
        bloqueos.addAll(nuevos);
        cambios = calcularCambios(bloqueos);
        cachePorTramo.clear();
        mascaraPorTramo.clear();
        memo = new MemoDistancias();
    }

    /**
     * Construye una malla sin bloqueos.
     */
    public Malla() {
        this(new ArrayList<>());
    }

    /**
     * Reune los instantes en que algun bloqueo empieza o deja de estar vigente.
     * Entre dos instantes consecutivos de esta lista, el conjunto de nodos
     * bloqueados es constante.
     *
     * @param bloqueos bloqueos programados
     * @return instantes de cambio, ordenados y sin repeticiones
     */
    private static int[] calcularCambios(List<Bloqueo> bloqueos) {
        Set<Integer> instantes = new TreeSet<>();
        for (Bloqueo bloqueo : bloqueos) {
            instantes.add(bloqueo.getInstanteInicio());
            instantes.add(bloqueo.getInstanteFin() + 1);
        }
        int[] cambios = new int[instantes.size()];
        int indice = 0;
        for (int instante : instantes) {
            cambios[indice++] = instante;
        }
        return cambios;
    }

    /**
     * Codifica un par de coordenadas en una clave larga unica.
     *
     * @param x coordenada horizontal
     * @param y coordenada vertical
     * @return clave que identifica al nodo
     */
    public static long codificar(int x, int y) {
        return ((long) x << 20) | y;
    }

    /**
     * Construye el conjunto de nodos que componen un tramo horizontal o
     * vertical entre dos puntos.
     *
     * @param x1 coordenada x del primer punto
     * @param y1 coordenada y del primer punto
     * @param x2 coordenada x del segundo punto
     * @param y2 coordenada y del segundo punto
     * @return conjunto de nodos del tramo, codificados
     */
    public static Set<Long> nodosDeTramo(int x1, int y1, int x2, int y2) {
        Set<Long> nodos = new HashSet<>();
        if (x1 == x2) {
            for (int y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
                nodos.add(codificar(x1, y));
            }
        } else if (y1 == y2) {
            for (int x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
                nodos.add(codificar(x, y1));
            }
        }
        return nodos;
    }

    /**
     * Distancia entre dos nodos con los bloqueos vigentes en un unico instante, como si todo el
     * tramo se recorriera en ese minuto. Solo sirve para estimaciones que no conocen la unidad
     * (heuristicas); para evaluar o trazar una ruta se usa
     * {@link #distancia(Nodo, Nodo, int, Vehiculo)}.
     *
     * @param origen   nodo de partida
     * @param destino  nodo de llegada
     * @param instante minuto absoluto en que se evaluan los bloqueos
     * @return distancia real, esquivando bloqueos si es necesario
     */
    public int distancia(Nodo origen, Nodo destino, int instante) {
        return distancia(origen, destino, instante, instante, kilometros -> instante, SIN_ENTRADA);
    }

    /**
     * Distancia que recorre una unidad entre dos nodos saliendo en el instante dado. Cada nodo se
     * evalua contra los bloqueos vigentes en el minuto en que la unidad llegaria a el, con su
     * velocidad y su refrigerio, igual que el reloj de {@link CalculadoraTiempos}.
     *
     * @param origen   nodo de partida
     * @param destino  nodo de llegada
     * @param salida   minuto absoluto en que la unidad sale del origen
     * @param vehiculo unidad que recorre el tramo
     * @return distancia real, esquivando los bloqueos que encontraria en el camino
     */
    public int distancia(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo) {
        if (cambios.length == 0 || origen.equals(destino)) {
            return origen.distanciaManhattan(destino);
        }
        long clave = claveDeConsulta(origen, destino, salida, vehiculo);
        int guardada = memo.buscar(clave);
        if (guardada != MemoDistancias.SIN_VALOR) {
            return guardada;
        }
        IntUnaryOperator llegada = kilometros -> instanteTrasRecorrer(salida, kilometros, vehiculo);
        int distancia = distancia(origen, destino, salida,
                llegada.applyAsInt(origen.distanciaManhattan(destino)), llegada, SIN_ENTRADA);
        memo.guardar(clave, distancia);
        return distancia;
    }

    /**
     * Distancia de un tramo que parte de un nodo al que la unidad entro desde el vecino {@code entrada}.
     * Si el origen sigue bloqueado en el minuto de salida, la unidad no puede atravesarlo ni girar a los
     * lados: da media vuelta y su primer paso es de regreso a {@code entrada} (LE-055). Si el origen ya
     * no esta bloqueado, o no se sabe por donde entro, coincide con
     * {@link #distancia(Nodo, Nodo, int, Vehiculo)}.
     *
     * @param origen   nodo de partida, por ejemplo el de una entrega sobre un tramo bloqueado
     * @param destino  nodo de llegada
     * @param salida   minuto absoluto en que la unidad sale del origen
     * @param vehiculo unidad que recorre el tramo
     * @param entrada  vecino desde el que la unidad entro al origen, o null si no se conoce
     * @return distancia real; {@link #DISTANCIA_SIN_CAMINO} si la media vuelta no deja camino
     */
    public int distancia(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo, Nodo entrada) {
        int indiceEntrada = indiceDeEntrada(origen, salida, entrada);
        if (indiceEntrada == SIN_ENTRADA || origen.equals(destino)) {
            return distancia(origen, destino, salida, vehiculo);
        }
        // Caso raro: no pasa por la memo porque su clave no distingue el nodo de entrada.
        IntUnaryOperator llegada = kilometros -> instanteTrasRecorrer(salida, kilometros, vehiculo);
        return distancia(origen, destino, salida, llegada.applyAsInt(origen.distanciaManhattan(destino)),
                llegada, indiceEntrada);
    }

    /**
     * Vecino desde el que la unidad entra al destino de un tramo, solo si ese destino sigue bloqueado
     * cuando la unidad vuelve a salir de el: es lo que el tramo siguiente necesita para dar media
     * vuelta. Si el bloqueo ya se levanto, la unidad sale por donde quiera y se devuelve null.
     *
     * @param origen          nodo de partida del tramo
     * @param destino         nodo de llegada del tramo
     * @param salida          minuto absoluto en que la unidad sale del origen
     * @param vehiculo        unidad que recorre el tramo
     * @param entrada         vecino desde el que la unidad entro al origen, o null
     * @param salidaSiguiente minuto en que la unidad sale del destino, tras el acondicionamiento
     * @return vecino de entrada al destino, o null si no restringe la salida siguiente
     */
    public Nodo entradaParaMediaVuelta(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo, Nodo entrada,
                                       int salidaSiguiente) {
        if (!estaBloqueado(destino, salidaSiguiente)) {
            return null;
        }
        if (origen.equals(destino)) {
            return entrada;
        }
        int indiceEntrada = indiceDeEntrada(origen, salida, entrada);
        IntUnaryOperator llegada = kilometros -> instanteTrasRecorrer(salida, kilometros, vehiculo);
        int hasta = llegada.applyAsInt(origen.distanciaManhattan(destino));
        if (indiceEntrada == SIN_ENTRADA && !rectanguloBloqueadoEntre(origen, destino, salida, hasta)) {
            return previoEnL(origen, destino);
        }
        int ultimo = buscarCaminoMasCorto(origen, destino, llegada, indiceEntrada, new int[TOTAL_NODOS],
                new int[TOTAL_NODOS]);
        return ultimo == NO_VISITADO ? null : new Nodo(ultimo / ALTO_INDICE, ultimo % ALTO_INDICE);
    }

    /**
     * Indica si un nodo es intransitable en un minuto dado.
     *
     * @param nodo     nodo a consultar
     * @param instante minuto absoluto
     * @return verdadero si algun bloqueo vigente en ese minuto contiene al nodo
     */
    public boolean estaBloqueado(Nodo nodo, int instante) {
        if (cambios.length == 0 || fueraDeMalla(nodo.getX(), nodo.getY())) {
            return false;
        }
        return estaBloqueado(mascaraBloqueadosEn(instante), indice(nodo.getX(), nodo.getY()));
    }

    /**
     * Camino entre dos nodos con los bloqueos vigentes en un unico instante. Su longitud coincide con
     * {@link #distancia(Nodo, Nodo, int)}.
     *
     * @param origen   nodo de partida
     * @param destino  nodo de llegada
     * @param instante minuto absoluto en que se evaluan los bloqueos
     * @return vertices del camino; un solo nodo si origen y destino coinciden
     */
    public List<Nodo> camino(Nodo origen, Nodo destino, int instante) {
        return camino(origen, destino, instante, instante, kilometros -> instante, SIN_ENTRADA);
    }

    /**
     * Camino que recorre una unidad entre dos nodos, como lista de vertices (origen, esquinas y
     * destino). Su longitud coincide con {@link #distancia(Nodo, Nodo, int, Vehiculo)}: si ningun
     * bloqueo toca el rectangulo mientras dura el viaje es el camino en L (primero el eje x); si lo
     * toca, el camino mas corto que no pisa un nodo bloqueado en el minuto en que la unidad pasa por
     * el. Se calcula una sola vez por despacho para dibujar la ruta; nunca dentro de los bucles de
     * busqueda.
     *
     * @param origen   nodo de partida
     * @param destino  nodo de llegada
     * @param salida   minuto absoluto en que la unidad sale del origen
     * @param vehiculo unidad que recorre el tramo
     * @return vertices del camino; un solo nodo si origen y destino coinciden
     */
    public List<Nodo> camino(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo) {
        return camino(origen, destino, salida, vehiculo, null);
    }

    /**
     * Camino de un tramo con la media vuelta de {@link #distancia(Nodo, Nodo, int, Vehiculo, Nodo)}: si el
     * origen sigue bloqueado al salir, el camino empieza regresando a {@code entrada}.
     *
     * @param origen   nodo de partida
     * @param destino  nodo de llegada
     * @param salida   minuto absoluto en que la unidad sale del origen
     * @param vehiculo unidad que recorre el tramo
     * @param entrada  vecino desde el que la unidad entro al origen, o null si no se conoce
     * @return vertices del camino; un solo nodo si origen y destino coinciden
     */
    public List<Nodo> camino(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo, Nodo entrada) {
        IntUnaryOperator llegada = kilometros -> instanteTrasRecorrer(salida, kilometros, vehiculo);
        return camino(origen, destino, salida, llegada.applyAsInt(origen.distanciaManhattan(destino)),
                llegada, indiceDeEntrada(origen, salida, entrada));
    }

    /**
     * Camino de Manhattan en L entre dos nodos, sin considerar bloqueos: primero el eje x, luego el y.
     *
     * @param origen  nodo de partida
     * @param destino nodo de llegada
     * @return vertices del camino; un solo nodo si origen y destino coinciden
     */
    public static List<Nodo> caminoEnL(Nodo origen, Nodo destino) {
        List<Nodo> vertices = new ArrayList<>();
        vertices.add(origen);
        Nodo esquina = new Nodo(destino.getX(), origen.getY());
        if (!esquina.equals(origen) && !esquina.equals(destino)) {
            vertices.add(esquina);
        }
        if (!destino.equals(origen)) {
            vertices.add(destino);
        }
        return vertices;
    }

    /**
     * @return bloqueos programados de la malla, de solo lectura
     */
    public List<Bloqueo> getBloqueos() {
        return Collections.unmodifiableList(bloqueos);
    }

    /**
     * Distancia de Manhattan sin considerar bloqueos.
     *
     * @param origen  nodo de partida
     * @param destino nodo de llegada
     * @return distancia de Manhattan
     */
    public int distancia(Nodo origen, Nodo destino) {
        return origen.distanciaManhattan(destino);
    }

    /**
     * Distancia con el atajo de Manhattan: la busqueda solo corre si algun bloqueo vigente entre la
     * salida y la llegada por el camino en L toca el rectangulo del recorrido.
     *
     * @param desde   minuto de salida
     * @param hasta   minuto de llegada por el camino en L
     * @param llegada minuto en que la unidad alcanza cada kilometro recorrido
     * @param indiceEntrada unico vecino por el que puede salir del origen, o SIN_ENTRADA
     */
    private int distancia(Nodo origen, Nodo destino, int desde, int hasta, IntUnaryOperator llegada,
                          int indiceEntrada) {
        if (origen.equals(destino) || !rectanguloBloqueadoEntre(origen, destino, desde, hasta)) {
            return origen.distanciaManhattan(destino);
        }
        int[] padre = new int[TOTAL_NODOS];
        int[] pasos = new int[TOTAL_NODOS];
        int ultimo = buscarCaminoMasCorto(origen, destino, llegada, indiceEntrada, padre, pasos);
        return ultimo == NO_VISITADO ? DISTANCIA_SIN_CAMINO : pasos[ultimo] + 1;
    }

    /**
     * Indica si una distancia devuelta por la malla corresponde a un recorrido posible.
     *
     * @param distancia distancia devuelta por alguno de los metodos de distancia
     * @return falso si los bloqueos no dejaban ningun camino
     */
    public static boolean hayCamino(int distancia) {
        return distancia < DISTANCIA_SIN_CAMINO;
    }

    private List<Nodo> camino(Nodo origen, Nodo destino, int desde, int hasta, IntUnaryOperator llegada,
                              int indiceEntrada) {
        if (origen.equals(destino) || !rectanguloBloqueadoEntre(origen, destino, desde, hasta)) {
            return caminoEnL(origen, destino);
        }
        int[] padre = new int[TOTAL_NODOS];
        int ultimo = buscarCaminoMasCorto(origen, destino, llegada, indiceEntrada, padre, new int[TOTAL_NODOS]);
        return ultimo == NO_VISITADO ? caminoEnL(origen, destino) : comprimir(armarCamino(padre, ultimo, destino));
    }

    /**
     * Minuto en que una unidad termina de recorrer una cantidad de kilometros, con el mismo calculo
     * que el reloj de las rutas: velocidad del tipo de unidad y pausa del refrigerio.
     */
    private static int instanteTrasRecorrer(int salida, int kilometros, Vehiculo vehiculo) {
        return CalendarioTurnos.avanzarConPausa(vehiculo.getId(), salida,
                CalculadoraTiempos.minutosDeViaje(kilometros, vehiculo));
    }

    /**
     * Indica si algun nodo bloqueado en algun momento del intervalo cae dentro del rectangulo de
     * movimiento. Recorre solo los tramos de tiempo que el intervalo atraviesa.
     *
     * @param desde primer minuto del intervalo
     * @param hasta ultimo minuto del intervalo
     * @return verdadero si el camino directo podria cruzar un bloqueo
     */
    private boolean rectanguloBloqueadoEntre(Nodo origen, Nodo destino, int desde, int hasta) {
        if (cambios.length == 0) {
            return false;
        }
        for (int tramo = tramoDe(desde); tramo <= tramoDe(hasta); tramo++) {
            if (caminoDirectoBloqueado(origen, destino, nodosBloqueadosDelTramo(tramo))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Clave con que se guarda una consulta de distancia. Dos unidades con la misma velocidad y el mismo
     * grupo de refrigerio recorren el tramo en los mismos minutos, asi que comparten resultado.
     *
     * @return clave de la consulta, o MemoDistancias.SIN_CLAVE si no se puede guardar
     */
    private long claveDeConsulta(Nodo origen, Nodo destino, int salida, Vehiculo vehiculo) {
        if (fueraDeMalla(origen.getX(), origen.getY()) || fueraDeMalla(destino.getX(), destino.getY())) {
            return MemoDistancias.SIN_CLAVE;
        }
        return MemoDistancias.clave(indice(origen.getX(), origen.getY()),
                indice(destino.getX(), destino.getY()), salida, vehiculo.getVelocidad(),
                Math.floorMod(vehiculo.getId(), ConfiguracionDominio.GRUPOS_REFRIGERIO));
    }

    /**
     * Nodos bloqueados en el instante, como mascara de bits sobre el indice lineal de nodos.
     *
     * @param instante minuto absoluto a consultar
     * @return mascara de nodos intransitables en ese instante; no debe modificarse
     */
    private long[] mascaraBloqueadosEn(int instante) {
        if (cambios.length == 0) {
            return sinBloqueos;
        }
        int tramo = tramoDe(instante);
        if (tramo < 0) {
            return sinBloqueos;
        }
        long[] mascara = mascaraPorTramo.get(tramo);
        if (mascara == null) {
            mascara = construirMascara(nodosBloqueadosDelTramo(tramo));
            mascaraPorTramo.put(tramo, mascara);
        }
        return mascara;
    }

    /**
     * Nodos bloqueados en algun minuto del intervalo, como mascara de bits. Casi siempre el intervalo cae
     * en un solo tramo de tiempo y se reutiliza su mascara; solo si cruza un cambio se arma la union.
     *
     * @param desde primer minuto del intervalo
     * @param hasta ultimo minuto del intervalo
     * @return mascara de nodos intransitables en algun momento del intervalo; no debe modificarse
     */
    private long[] mascaraBloqueadosDurante(int desde, int hasta) {
        int primero = tramoDe(desde);
        int ultimo = tramoDe(hasta);
        if (cambios.length == 0 || primero == ultimo) {
            return mascaraBloqueadosEn(desde);
        }
        long[] union = nuevaMascara();
        for (int tramo = Math.max(primero, 0); tramo <= ultimo; tramo++) {
            long[] mascara = mascaraBloqueadosEn(cambios[tramo]);
            for (int palabra = 0; palabra < union.length; palabra++) {
                union[palabra] |= mascara[palabra];
            }
        }
        return union;
    }

    private long[] construirMascara(Set<Long> bloqueados) {
        long[] mascara = nuevaMascara();
        for (long nodo : bloqueados) {
            int x = (int) (nodo >>> 20);
            int y = (int) (nodo & 0xFFFFF);
            if (!fueraDeMalla(x, y)) {
                int indice = indice(x, y);
                mascara[indice >> DESPLAZAMIENTO_PALABRA] |= 1L << (indice & MASCARA_BIT);
            }
        }
        return mascara;
    }

    private static long[] nuevaMascara() {
        return new long[(TOTAL_NODOS >> DESPLAZAMIENTO_PALABRA) + 1];
    }

    private static boolean estaBloqueado(long[] mascara, int indice) {
        return (mascara[indice >> DESPLAZAMIENTO_PALABRA] >>> (indice & MASCARA_BIT) & 1L) != 0;
    }

    /**
     * @param tramo indice del tramo de tiempo; -1 es el tramo previo al primer bloqueo
     * @return nodos bloqueados durante ese tramo
     */
    private Set<Long> nodosBloqueadosDelTramo(int tramo) {
        if (tramo < 0) {
            return Set.of();
        }
        return cachePorTramo.computeIfAbsent(tramo, indice -> construirBloqueados(cambios[indice]));
    }

    /**
     * Identifica el tramo de tiempo al que pertenece un instante. Todos los
     * instantes de un mismo tramo comparten el conjunto de nodos bloqueados.
     *
     * @param instante instante a ubicar
     * @return indice del tramo
     */
    private int tramoDe(int instante) {
        int posicion = Arrays.binarySearch(cambios, instante);
        return posicion >= 0 ? posicion : -posicion - 2;
    }

    /**
     * Calcula el conjunto de nodos bloqueados de un instante recorriendo la
     * lista de bloqueos. Se invoca una vez por tramo de tiempo, no por consulta.
     *
     * @param instante instante del tramo
     * @return nodos bloqueados, codificados
     */
    private Set<Long> construirBloqueados(int instante) {
        Set<Long> bloqueados = new HashSet<>();
        for (Bloqueo bloqueo : bloqueos) {
            if (bloqueo.estaVigente(instante)) {
                bloqueados.addAll(bloqueo.getNodosBloqueados());
            }
        }
        return bloqueados;
    }

    /**
     * Indica si el rectangulo de movimiento entre origen y destino toca algun
     * nodo bloqueado.
     *
     * @param origen     nodo de partida
     * @param destino    nodo de llegada
     * @param bloqueados nodos intransitables
     * @return verdadero si el camino directo cruza un nodo bloqueado
     */
    private boolean caminoDirectoBloqueado(Nodo origen, Nodo destino, Set<Long> bloqueados) {
        int minX = Math.min(origen.getX(), destino.getX());
        int maxX = Math.max(origen.getX(), destino.getX());
        int minY = Math.min(origen.getY(), destino.getY());
        int maxY = Math.max(origen.getY(), destino.getY());
        // Se recorre lo mas pequeno: los nodos bloqueados vigentes suelen ser
        // muchos menos que las celdas del rectangulo que encierra al recorrido.
        if (bloqueados.size() < (long) (maxX - minX + 1) * (maxY - minY + 1)) {
            for (long nodo : bloqueados) {
                int x = (int) (nodo >>> 20);
                int y = (int) (nodo & 0xFFFFF);
                if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
                    return true;
                }
            }
            return false;
        }
        for (int x = minX; x <= maxX; x++) {
            for (int y = minY; y <= maxY; y++) {
                if (bloqueados.contains(codificar(x, y))) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * Busqueda en amplitud del camino mas corto sobre los nodos transitables. Como la cola avanza
     * kilometro a kilometro, todos los vecinos de un nodo se alcanzan en el mismo minuto y se
     * descartan los que esten bloqueados en ese minuto. El destino siempre se acepta: si esta
     * bloqueado, la unidad da el ultimo paso desde el vecino transitable y el costo es finito. Con
     * un indice de entrada, el origen es un nodo bloqueado del que la unidad solo sale dando media
     * vuelta: el unico primer paso permitido es ese vecino. Un nodo intermedio tampoco sirve si se
     * bloquea mientras la unidad sigue sobre el, como cuando el refrigerio la detiene ahi.
     *
     * @param origen        nodo de partida, distinto del destino
     * @param destino       nodo de llegada
     * @param llegada       minuto en que la unidad alcanza cada kilometro recorrido
     * @param indiceEntrada unico vecino por el que puede salir del origen, o SIN_ENTRADA
     * @param padre         arreglo de salida: de que nodo se llego a cada uno
     * @param pasos         arreglo de salida: kilometros recorridos hasta cada nodo
     * @return indice del nodo desde el que se da el ultimo paso al destino, o NO_VISITADO si no hay camino
     */
    private int buscarCaminoMasCorto(Nodo origen, Nodo destino, IntUnaryOperator llegada, int indiceEntrada,
                                     int[] padre, int[] pasos) {
        int indiceOrigen = indice(origen.getX(), origen.getY());
        int[] cola = iniciarBusqueda(indiceOrigen, padre);
        int cabeza = 0;
        int fin = 1;
        int pasoEvaluado = -1;
        long[][] mascaras = new long[2][];
        while (cabeza < fin) {
            int actual = cola[cabeza++];
            // La cola sale ordenada por kilometros: las mascaras cambian solo al pasar al siguiente.
            if (pasos[actual] + 1 != pasoEvaluado) {
                pasoEvaluado = pasos[actual] + 1;
                actualizarMascaras(mascaras, llegada, pasoEvaluado);
            }
            // Si un bloqueo empieza con la unidad aun en el nodo (en su refrigerio, por ejemplo), no sale de el.
            if (actual != indiceOrigen && estaBloqueado(mascaras[MASCARA_ESPERA], actual)) {
                continue;
            }
            long[] bloqueados = mascaras[MASCARA_PASO];
            for (int[] direccion : DIRECCIONES) {
                int nuevoX = actual / ALTO_INDICE + direccion[0];
                int nuevoY = actual % ALTO_INDICE + direccion[1];
                if (actual == indiceOrigen && esSalidaVetada(nuevoX, nuevoY, indiceEntrada)) {
                    continue;
                }
                if (nuevoX == destino.getX() && nuevoY == destino.getY()) {
                    return actual;
                }
                if (fueraDeMalla(nuevoX, nuevoY) || padre[indice(nuevoX, nuevoY)] != NO_VISITADO
                        || estaBloqueado(bloqueados, indice(nuevoX, nuevoY))) {
                    continue;
                }
                padre[indice(nuevoX, nuevoY)] = actual;
                pasos[indice(nuevoX, nuevoY)] = pasoEvaluado;
                cola[fin++] = indice(nuevoX, nuevoY);
            }
        }
        return NO_VISITADO;
    }

    /**
     * Prepara la busqueda en amplitud: ningun nodo visitado salvo el origen, que es el unico en la cola.
     * Cada nodo entra a la cola una sola vez, asi que un arreglo del tamano de la malla alcanza.
     *
     * @return cola de la busqueda con el origen en la primera posicion
     */
    private static int[] iniciarBusqueda(int indiceOrigen, int[] padre) {
        Arrays.fill(padre, NO_VISITADO);
        padre[indiceOrigen] = RAIZ;
        int[] cola = new int[TOTAL_NODOS];
        cola[0] = indiceOrigen;
        return cola;
    }

    /**
     * Calcula las dos mascaras de un kilometro de la busqueda: los nodos bloqueados al llegar al
     * kilometro {@code paso}, y los que se bloquean en algun momento entre la llegada al kilometro
     * anterior y la salida de el, que es cuando la unidad sigue detenida sobre ese nodo.
     */
    private void actualizarMascaras(long[][] mascaras, IntUnaryOperator llegada, int paso) {
        int llegadaAlPaso = llegada.applyAsInt(paso);
        mascaras[MASCARA_PASO] = mascaraBloqueadosEn(llegadaAlPaso);
        mascaras[MASCARA_ESPERA] = mascaraBloqueadosDurante(llegada.applyAsInt(paso - 1), llegadaAlPaso);
    }

    /**
     * Durante la media vuelta, cualquier paso fuera del origen que no sea el de regreso al vecino de
     * entrada atravesaria el nodo bloqueado o giraria a un lado.
     */
    private boolean esSalidaVetada(int x, int y, int indiceEntrada) {
        return indiceEntrada != SIN_ENTRADA && (fueraDeMalla(x, y) || indice(x, y) != indiceEntrada);
    }

    /**
     * Indice del vecino por el que la unidad tiene que salir del origen, si le toca media vuelta: el
     * origen esta bloqueado en el minuto de salida y se sabe desde que vecino entro.
     *
     * @return indice del vecino de entrada, o SIN_ENTRADA si la salida es libre
     */
    private int indiceDeEntrada(Nodo origen, int salida, Nodo entrada) {
        if (entrada == null || origen.distanciaManhattan(entrada) != 1
                || fueraDeMalla(entrada.getX(), entrada.getY()) || !estaBloqueado(origen, salida)) {
            return SIN_ENTRADA;
        }
        return indice(entrada.getX(), entrada.getY());
    }

    /**
     * Vecino desde el que se llega al destino por el camino en L de {@link #caminoEnL}: el ultimo
     * kilometro es sobre el eje y, salvo que origen y destino esten en la misma fila.
     */
    private static Nodo previoEnL(Nodo origen, Nodo destino) {
        if (origen.getY() != destino.getY()) {
            return new Nodo(destino.getX(), destino.getY() - Integer.signum(destino.getY() - origen.getY()));
        }
        return new Nodo(destino.getX() - Integer.signum(destino.getX() - origen.getX()), destino.getY());
    }

    private static List<Nodo> armarCamino(int[] padre, int ultimo, Nodo destino) {
        LinkedList<Nodo> nodos = new LinkedList<>();
        nodos.addFirst(destino);
        for (int actual = ultimo; actual != RAIZ; actual = padre[actual]) {
            nodos.addFirst(new Nodo(actual / ALTO_INDICE, actual % ALTO_INDICE));
        }
        return nodos;
    }

    /**
     * Deja solo los vertices: quita los nodos intermedios de cada segmento recto.
     */
    private static List<Nodo> comprimir(List<Nodo> nodos) {
        List<Nodo> vertices = new ArrayList<>();
        for (int i = 0; i < nodos.size(); i++) {
            boolean extremo = i == 0 || i == nodos.size() - 1;
            if (extremo || !esColineal(nodos.get(i - 1), nodos.get(i), nodos.get(i + 1))) {
                vertices.add(nodos.get(i));
            }
        }
        return vertices;
    }

    private static boolean esColineal(Nodo anterior, Nodo actual, Nodo siguiente) {
        return (anterior.getX() == actual.getX() && actual.getX() == siguiente.getX())
                || (anterior.getY() == actual.getY() && actual.getY() == siguiente.getY());
    }

    private static int indice(int x, int y) {
        return x * ALTO_INDICE + y;
    }

    /**
     * @param x coordenada horizontal
     * @param y coordenada vertical
     * @return verdadero si el nodo cae fuera de los limites de la malla
     */
    private boolean fueraDeMalla(int x, int y) {
        return x < 0 || x > ConfiguracionDominio.MALLA_ANCHO
                || y < 0 || y > ConfiguracionDominio.MALLA_ALTO;
    }
}
