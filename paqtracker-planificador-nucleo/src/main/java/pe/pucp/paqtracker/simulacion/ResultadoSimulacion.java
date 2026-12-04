package pe.pucp.paqtracker.simulacion;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

/**
 * Resultado agregado de una simulacion dinamica: metricas de cumplimiento, uso
 * de flota y el detalle de los incumplimientos observados.
 */
public final class ResultadoSimulacion {

    /** Valor de {@link #getInstanteColapso()} mientras no se declare el colapso. */
    public static final int SIN_COLAPSO = -1;

    private int totalEntregas;
    private int totalIncumplimientos;
    private double distanciaTotal;
    private int replanificaciones;
    private int picoUnidadesEnUso;
    private ColapsoLogistico colapso;
    private int urgentesRepartidos;
    private double costoTotal;
    private double fitnessAcumulado;
    private long retrasoTotalMinutos;
    private int entregasTarde;
    private long holguraTotalMinutos;
    private int entregasATiempo;
    private long productosEntregados;
    private long productosFueraDePlazo;
    private long retrasoPonderadoPorProductos;
    private long tiempoComputoMaximoMs;
    private long tiempoComputoTotalMs;
    private int ejecucionesMedidas;
    private int averiasAtendidas;
    private int reposicionamientos;
    private int pedidosDesviados;
    private int unidadesDesviadas;
    private double distanciaReposicionamiento;
    private final Map<String, Integer> usoPorTipo;
    private final List<String> detalleIncumplimientos;

    /**
     * Crea un resultado vacio, sin colapso registrado.
     */
    public ResultadoSimulacion() {
        this.usoPorTipo = new TreeMap<>();
        this.detalleIncumplimientos = new ArrayList<>();
    }

    public int getTotalEntregas() {
        return totalEntregas;
    }

    public void sumarEntregas(int cantidad) {
        this.totalEntregas += cantidad;
    }

    public int getTotalIncumplimientos() {
        return totalIncumplimientos;
    }

    public void sumarIncumplimientos(int cantidad) {
        this.totalIncumplimientos += cantidad;
    }

    public double getDistanciaTotal() {
        return distanciaTotal;
    }

    public void sumarDistancia(double distancia) {
        this.distanciaTotal += distancia;
    }

    public double getCostoTotal() {
        return costoTotal;
    }

    public void sumarCosto(double costo) {
        this.costoTotal += costo;
    }

    /**
     * @return suma del fitness de los planes despachados hasta el momento
     */
    public double getFitnessAcumulado() {
        return fitnessAcumulado;
    }

    /**
     * Acumula el fitness del plan elegido en un ciclo de planificacion. Es la
     * variable respuesta primaria del experimento numerico: el fitness
     * acumulado hasta cada corte de la simulacion.
     *
     * @param fitness fitness del plan despachado en el ciclo
     */
    public void sumarFitness(double fitness) {
        this.fitnessAcumulado += fitness;
    }

    /**
     * Registra el margen con que llega una entrega despachada. Separa las dos
     * poblaciones que interesan a la calibracion: las que llegan tarde aportan
     * al retraso promedio y las que llegan a tiempo, a la holgura promedio.
     *
     * @param holgura minutos entre la llegada y la hora limite; negativa si llega tarde
     */
    public void registrarMargenEntrega(int holgura, int productos) {
        this.productosEntregados += productos;
        if (holgura < 0) {
            this.retrasoTotalMinutos += -holgura;
            this.entregasTarde++;
            this.productosFueraDePlazo += productos;
            this.retrasoPonderadoPorProductos += (long) -holgura * productos;
            return;
        }
        this.holguraTotalMinutos += holgura;
        this.entregasATiempo++;
    }

    /**
     * Deshace un {@link #registrarMargenEntrega} con los mismos valores. Se usa cuando una averia
     * cambia la llegada de una entrega ya despachada: tipo 1 la retrasa y tipo 2 y 3 la liberan para
     * que vuelva a despacharse, y sin retirarla se contaria dos veces.
     *
     * @param holgura  holgura con que se registro la entrega
     * @param productos productos con que se registro la entrega
     */
    public void retirarMargenEntrega(int holgura, int productos) {
        this.productosEntregados -= productos;
        if (holgura < 0) {
            this.retrasoTotalMinutos -= -holgura;
            this.entregasTarde--;
            this.productosFueraDePlazo -= productos;
            this.retrasoPonderadoPorProductos -= (long) -holgura * productos;
            return;
        }
        this.holguraTotalMinutos -= holgura;
        this.entregasATiempo--;
    }

    /**
     * @return entregas previstas despues de su hora limite
     */
    public int getEntregasTarde() {
        return entregasTarde;
    }

    /**
     * @return minutos de retraso sumados sobre las entregas tarde
     */
    public long getRetrasoTotalMinutos() {
        return retrasoTotalMinutos;
    }

    /**
     * @return minutos de retraso por producto, sumados sobre las entregas tarde
     */
    public long getRetrasoPonderadoPorProductos() {
        return retrasoPonderadoPorProductos;
    }

    /**
     * @return planificaciones cuyo tiempo de computo se midio
     */
    public int getEjecucionesMedidas() {
        return ejecucionesMedidas;
    }

    /**
     * @return unidades de producto despachadas, contadas sobre las entregas que
     *         salieron en una ruta
     */
    public long getProductosEntregados() {
        return productosEntregados;
    }

    /**
     * @return unidades de producto que llegaron despues de su hora limite
     */
    public long getProductosFueraDePlazo() {
        return productosFueraDePlazo;
    }

    /**
     * Retraso promedio ponderado por la cantidad de producto: un pedido grande
     * que llega tarde pesa mas que uno pequeño. Es la metrica de decision del
     * experimento, porque la unidad del dominio es el producto.
     *
     * @return minutos de retraso promedio por producto afectado, o cero si no
     *         hubo entregas tardias
     */
    public double getRetrasoPromedioPonderadoMinutos() {
        return productosFueraDePlazo == 0 ? 0.0
                : (double) retrasoPonderadoPorProductos / productosFueraDePlazo;
    }

    /**
     * @return minutos de retraso promedio entre las entregas que llegaron tarde,
     *         o cero si todas llegaron dentro del plazo
     */
    public double getRetrasoPromedioMinutos() {
        return entregasTarde == 0 ? 0.0 : (double) retrasoTotalMinutos / entregasTarde;
    }

    /**
     * @return holgura promedio, en minutos, de las entregas que llegaron dentro
     *         del plazo, o cero si no hubo ninguna
     */
    public double getHolguraPromedioMinutos() {
        return entregasATiempo == 0 ? 0.0 : (double) holguraTotalMinutos / entregasATiempo;
    }

    /**
     * Registra el tiempo de computo Ta de una ejecucion del planificador (LE-059).
     *
     * @param milisegundos tiempo real que tomo la planificacion
     */
    public void registrarTiempoComputo(long milisegundos) {
        this.tiempoComputoMaximoMs = Math.max(this.tiempoComputoMaximoMs, milisegundos);
        this.tiempoComputoTotalMs += milisegundos;
        this.ejecucionesMedidas++;
    }

    public long getTiempoComputoMaximoMs() {
        return tiempoComputoMaximoMs;
    }

    /**
     * @return tiempo de computo acumulado por el planificador, en milisegundos
     */
    public long getTiempoComputoTotalMs() {
        return tiempoComputoTotalMs;
    }

    /**
     * @return Ta promedio en milisegundos, o cero si no hubo ejecuciones
     */
    public double getTiempoComputoPromedioMs() {
        return ejecucionesMedidas == 0 ? 0.0 : (double) tiempoComputoTotalMs / ejecucionesMedidas;
    }

    public int getReplanificaciones() {
        return replanificaciones;
    }

    public void incrementarReplanificaciones() {
        this.replanificaciones++;
    }

    public int getPicoUnidadesEnUso() {
        return picoUnidadesEnUso;
    }

    public void actualizarPico(int enUso) {
        this.picoUnidadesEnUso = Math.max(this.picoUnidadesEnUso, enUso);
    }

    /**
     * @return minuto en que se declaro el colapso, o {@link #SIN_COLAPSO} si no ocurrio
     */
    public int getInstanteColapso() {
        return colapso == null ? SIN_COLAPSO : colapso.getInstante();
    }

    /**
     * @return colapso declarado con el pedido que lo causo, o vacio si no ocurrio
     */
    public Optional<ColapsoLogistico> getColapso() {
        return Optional.ofNullable(colapso);
    }

    /**
     * Declara el colapso logistico. Solo cuenta el primero: el colapso es un
     * evento unico y los incumplimientos posteriores ya no lo cambian.
     *
     * @param colapso colapso observado
     */
    void registrarColapso(ColapsoLogistico colapso) {
        if (this.colapso == null) {
            this.colapso = colapso;
        }
    }

    public int getUrgentesRepartidos() {
        return urgentesRepartidos;
    }

    /**
     * Registra un pedido urgente que se repartio entre varias unidades para
     * llegar dentro del plazo.
     */
    public void registrarReparto() {
        this.urgentesRepartidos++;
    }

    /**
     * @return pedidos urgentes atendidos desviando unidades en ruta
     */
    public int getPedidosDesviados() {
        return pedidosDesviados;
    }

    /**
     * @return unidades en ruta desviadas hacia un pedido urgente; una por cada unidad y pedido
     */
    public int getUnidadesDesviadas() {
        return unidadesDesviadas;
    }

    /**
     * Registra un pedido urgente atendido desviando unidades en ruta.
     *
     * @param unidades unidades desviadas para cubrirlo
     */
    public void registrarDesvio(int unidades) {
        this.pedidosDesviados++;
        this.unidadesDesviadas += unidades;
    }

    /**
     * @return viajes en vacio de una unidad desde un intermedio sin stock hasta el central
     */
    public int getReposicionamientos() {
        return reposicionamientos;
    }

    /**
     * @return kilometros recorridos en esos viajes en vacio; ya estan incluidos en la distancia total
     */
    public double getDistanciaReposicionamiento() {
        return distanciaReposicionamiento;
    }

    /**
     * Registra un viaje en vacio de reposicionamiento y suma su distancia al total.
     *
     * @param distancia kilometros del viaje
     */
    public void registrarReposicionamiento(double distancia) {
        this.reposicionamientos++;
        this.distanciaReposicionamiento += distancia;
        this.distanciaTotal += distancia;
    }

    public int getAveriasAtendidas() {
        return averiasAtendidas;
    }

    /**
     * Registra una averia procesada durante la simulacion.
     */
    public void registrarAveria() {
        this.averiasAtendidas++;
    }

    public Map<String, Integer> getUsoPorTipo() {
        return usoPorTipo;
    }

    public void registrarUso(String tipo) {
        this.usoPorTipo.merge(tipo, 1, Integer::sum);
    }

    public List<String> getDetalleIncumplimientos() {
        return detalleIncumplimientos;
    }
}
