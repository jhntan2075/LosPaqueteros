package pe.pucp.paqtracker.modelo;

/**
 * Unidad de transporte concreta de la flota.
 *
 * A diferencia de un modelo estatico, el almacen de origen no es un atributo
 * fijo: la posicion cambia a medida que la unidad completa rutas. Al inicio de
 * la operacion todas las unidades se encuentran en el almacen central. Una
 * unidad en transito deja de estar disponible y no entra en la planificacion
 * hasta que retorna a un almacen.
 */
public final class Vehiculo {

    /** Turno en que la unidad aun no ha comido nunca. */
    private static final int SIN_REFRIGERIO = Integer.MIN_VALUE;

    private final int id;
    private final TipoVehiculo tipo;
    private final int capacidad;
    private final int velocidad;
    private final double costoPorKm;
    private Almacen posicion;
    private Nodo ubicacionActual;
    private EstadoVehiculo estado;
    /** Inicio del ultimo turno en que la unidad tomo su refrigerio (LE-024). */
    private int turnoRefrigerio = SIN_REFRIGERIO;
    /** Minuto en que termina el refrigerio en curso o el ultimo tomado. */
    private int finRefrigerio = SIN_REFRIGERIO;

    /**
     * @param id       identificador de la unidad
     * @param tipo     tipo de unidad (define capacidad y velocidad)
     * @param posicion almacen en que se encuentra inicialmente
     */
    public Vehiculo(int id, TipoVehiculo tipo, Almacen posicion) {
        this(id, tipo, posicion, ParametrosDominio.ParametrosUnidad.de(tipo));
    }

    /**
     * @param id         identificador de la unidad
     * @param tipo       tipo de unidad
     * @param posicion   almacen en que se encuentra inicialmente
     * @param parametros capacidad, velocidad y costo configurados para el tipo (B04)
     */
    public Vehiculo(int id, TipoVehiculo tipo, Almacen posicion, ParametrosDominio.ParametrosUnidad parametros) {
        this.id = id;
        this.tipo = tipo;
        this.capacidad = parametros.capacidad();
        this.velocidad = parametros.velocidadKmH();
        this.costoPorKm = parametros.costoPorKm();
        this.posicion = posicion;
        this.ubicacionActual = posicion.getUbicacion();
        this.estado = EstadoVehiculo.DISPONIBLE_EN_ALMACEN;
    }

    public int getId() {
        return id;
    }

    public TipoVehiculo getTipo() {
        return tipo;
    }

    public Almacen getPosicion() {
        return posicion;
    }

    /**
     * Fija el almacen de la unidad; sincroniza tambien su ubicacion real, que
     * hasta este punto puede haber quedado en un punto que no es un almacen
     * (ver {@link #fijarUbicacionAveria}).
     *
     * @param posicion almacen en que queda la unidad
     */
    public void setPosicion(Almacen posicion) {
        this.posicion = posicion;
        this.ubicacionActual = posicion.getUbicacion();
    }

    /**
     * @return el punto exacto de la malla en que se encuentra la unidad ahora,
     *         que puede no ser un almacen mientras esta averiada
     */
    public Nodo getUbicacionActual() {
        return ubicacionActual;
    }

    /**
     * Registra el punto exacto en que quedo inmovilizada la unidad por una
     * averia, sin alterar {@link #getPosicion()} (que en ese momento no es
     * relevante para el planificador, porque la unidad no esta disponible).
     *
     * @param ubicacion punto de la malla en que ocurrio la averia
     */
    public void fijarUbicacionAveria(Nodo ubicacion) {
        this.ubicacionActual = ubicacion;
    }

    public EstadoVehiculo getEstado() {
        return estado;
    }

    public void setEstado(EstadoVehiculo estado) {
        this.estado = estado;
    }

    /**
     * Manda a la unidad a su refrigerio desde ahora y lo anota en el turno.
     *
     * @param instante minuto absoluto en que empieza
     * @param turno    minuto absoluto de inicio del turno en que lo toma
     */
    public void iniciarRefrigerio(int instante, int turno) {
        this.estado = EstadoVehiculo.EN_REFRIGERIO;
        this.turnoRefrigerio = turno;
        this.finRefrigerio = instante + ConfiguracionDominio.MINUTOS_REFRIGERIO;
    }

    /**
     * @param turno minuto absoluto de inicio de un turno
     * @return verdadero si la unidad ya tomo su refrigerio en ese turno
     */
    public boolean tomoRefrigerioEnTurno(int turno) {
        return turnoRefrigerio == turno;
    }

    /**
     * @return minuto absoluto en que termina el refrigerio en curso o el ultimo tomado
     */
    public int getFinRefrigerio() {
        return finRefrigerio;
    }

    /**
     * @return verdadero si la unidad esta libre en un almacen para planificar
     */
    public boolean estaDisponible() {
        return estado == EstadoVehiculo.DISPONIBLE_EN_ALMACEN;
    }

    public int getCapacidad() {
        return capacidad;
    }

    /**
     * @return velocidad de la unidad en km/h
     */
    public int getVelocidad() {
        return velocidad;
    }

    /**
     * @return costo por kilometro recorrido
     */
    public double getCostoPorKm() {
        return costoPorKm;
    }

    @Override
    public String toString() {
        return tipo + "#" + id;
    }
}
