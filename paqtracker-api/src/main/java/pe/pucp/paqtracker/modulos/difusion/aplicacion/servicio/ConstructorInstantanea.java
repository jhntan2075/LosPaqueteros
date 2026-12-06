package pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteRangosSemaforo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.AlmacenEnMapa;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.AveriaEnCurso;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.BloqueoEnMapa;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.ContextoInstantanea;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.Coordenada;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.ParadaPendiente;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.PausaEnTramo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.TramoEnCurso;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.UnidadEnMapa;
import pe.pucp.paqtracker.simulacion.SimulacionEnCurso;
import pe.pucp.paqtracker.simulacion.UnidadEnTransito;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Construye la instantanea que se difunde a partir del estado de la simulacion. Se invoca en el hilo
 * del motor de la ejecucion, el unico que puede leer la simulacion.
 */
@Component
public class ConstructorInstantanea {

    private static final double MILISEGUNDOS_POR_MINUTO = 60_000.0;

    /**
     * Minutos simulados hacia adelante en que se difunden los bloqueos que aun no empiezan. Cubre de sobra
     * lo que el cliente extrapola su reloj sin instantaneas nuevas (5 s reales con k = 180 son 15 minutos).
     */
    static final int ANTICIPO_BLOQUEOS_MINUTOS = 30;
    private final FuenteRangosSemaforo semaforo;

    /**
     * @param semaforo rangos del semaforo vigentes, con los cortes de inventario; se consultan en cada instantanea
     */
    public ConstructorInstantanea(FuenteRangosSemaforo semaforo) {
        this.semaforo = semaforo;
    }

    /**
     * @param contexto   datos de la ejecucion (reloj, estado, pedidos e indicadores)
     * @param simulacion simulacion de la ejecucion
     * @return instantanea inmutable lista para difundir
     */
    public MensajeEstadoEjecucion construir(ContextoInstantanea contexto, SimulacionEnCurso simulacion) {
        double minuto = contexto.minutoSimulado();
        LineaTiempo lineaTiempo = contexto.lineaTiempo();
        Map<Integer, UnidadEnTransito> enTransito = new HashMap<>();
        for (UnidadEnTransito unidad : simulacion.getUnidadesEnTransito()) {
            enTransito.put(unidad.getVehiculo().getId(), unidad);
        }
        List<UnidadEnMapa> unidades = new ArrayList<>();
        for (Vehiculo vehiculo : simulacion.getFlota()) {
            unidades.add(construirUnidad(vehiculo, enTransito.get(vehiculo.getId()), minuto, contexto));
        }
        // Una simulacion trae sus propios rangos; el dia a dia (sin ellos) sigue los globales vigentes.
        RangosSemaforo rangos = contexto.rangosSemaforo() == null ? semaforo.vigentes() : contexto.rangosSemaforo();
        List<AlmacenEnMapa> almacenes = simulacion.getAlmacenes().stream()
                .map(almacen -> construirAlmacen(almacen, rangos)).toList();
        Long inicioReal = contexto.relojRealInicio() == null ? null : contexto.relojRealInicio().toEpochMilli();
        long transcurridoReal = inicioReal == null ? 0L
                : contexto.relojReal().toInstant().toEpochMilli() - inicioReal;
        return new MensajeEstadoEjecucion(contexto.ejecucionId(), contexto.tipoEscenario(), contexto.estado(),
                contexto.pasoSc(), lineaTiempo.aMilisegundos(minuto), lineaTiempo.formatear(minuto),
                lineaTiempo.aMilisegundos(contexto.minutoInicial()),
                Math.round((minuto - contexto.minutoInicial()) * MILISEGUNDOS_POR_MINUTO),
                LineaTiempo.formatear(contexto.relojReal()), inicioReal, transcurridoReal,
                contexto.factorAceleracion(), unidades, almacenes, contexto.pedidos(),
                bloqueosVisibles(simulacion.getBloqueos(), minuto, lineaTiempo), contexto.indicadores(),
                contexto.entregadosRecientes());
    }

    /**
     * Posicion de una unidad en su tramo: avance proporcional al tiempo sobre el camino real.
     *
     * @param tramo  tramo en curso
     * @param minuto minuto simulado actual
     * @return posicion interpolada
     */
    static Coordenada interpolar(Tramo tramo, double minuto) {
        return RecorridoCamino.posicion(tramo.getCamino(), avance(tramo, minuto));
    }

    /**
     * Ruta que le falta recorrer a una unidad: desde su posicion por el resto del tramo en curso y por
     * todos los tramos siguientes hasta el almacen de retorno.
     *
     * @param transito unidad en transito
     * @param minuto   minuto simulado actual
     * @return polilinea pendiente; vacia si ya termino su ruta
     */
    static List<Coordenada> rutaRestante(UnidadEnTransito transito, double minuto) {
        List<Coordenada> ruta = new ArrayList<>();
        for (Tramo tramo : transito.getTramos()) {
            if (tramo.getLlegada() <= minuto) {
                continue;
            }
            List<Coordenada> parte = RecorridoCamino.restante(tramo.getCamino(), avance(tramo, minuto));
            for (Coordenada punto : parte) {
                if (ruta.isEmpty() || !ruta.get(ruta.size() - 1).equals(punto)) {
                    ruta.add(punto);
                }
            }
        }
        return ruta;
    }

    /**
     * Donde esta una unidad en transito que no recorre ningun tramo en el minuto dado. Si aun no sale, en su
     * punto de partida; si ya termino, en su almacen de destino. Antes se la ponia siempre en el destino, y una
     * unidad despachada para un minuto que el reloj aun no alcanzaba aparecia en otro almacen antes de salir.
     *
     * @param transito unidad en transito
     * @param minuto   minuto simulado actual
     * @return coordenada de la unidad
     */
    static Coordenada ubicacionFueraDeTramo(UnidadEnTransito transito, double minuto) {
        List<Tramo> tramos = transito.getTramos();
        int salida = tramos.isEmpty() ? transito.getSalida() : tramos.get(0).getSalida();
        if (minuto < salida) {
            return RecorridoCamino.coordenada(tramos.isEmpty() ? transito.getOrigen().getUbicacion()
                    : tramos.get(0).getOrigen());
        }
        return RecorridoCamino.coordenada(transito.getDestino().getUbicacion());
    }

    /** Avance sobre el camino con el reloj del planificador: la unidad no se mueve durante su refrigerio. */
    private static double avance(Tramo tramo, double minuto) {
        return tramo.getLlegada() <= tramo.getSalida() ? 1.0 : tramo.fraccionRecorridaEn(minuto);
    }

    private UnidadEnMapa construirUnidad(Vehiculo vehiculo, UnidadEnTransito transito, double minuto,
                                         ContextoInstantanea contexto) {
        // Fuera de ruta la unidad esta en su almacen, salvo si se averio en camino: queda en el punto de la averia.
        Coordenada ubicacion = RecorridoCamino.coordenada(vehiculo.getUbicacionActual());
        TramoEnCurso tramoEnCurso = null;
        List<Coordenada> rutaRestante = List.of();
        List<ParadaPendiente> paradas = new ArrayList<>();
        int carga = 0;
        double distanciaRuta = 0.0;
        if (transito != null) {
            for (Tramo parte : transito.getTramos()) {
                distanciaRuta += RecorridoCamino.longitud(parte.getCamino());
            }
            Tramo tramo = transito.tramoEnCurso((int) Math.floor(minuto)).orElse(null);
            ubicacion = tramo == null ? ubicacionFueraDeTramo(transito, minuto) : interpolar(tramo, minuto);
            tramoEnCurso = tramo == null ? null : construirTramo(tramo, contexto.lineaTiempo());
            rutaRestante = rutaRestante(transito, minuto);
            for (Tramo pendiente : transito.getTramos()) {
                if (pendiente.esEntrega() && pendiente.getLlegada() > minuto) {
                    carga += pendiente.getCantidad();
                    paradas.add(new ParadaPendiente(NomenclaturaOperacion.codigoPedido(pendiente.getIdPedido()),
                            RecorridoCamino.coordenada(pendiente.getDestino()), pendiente.getCantidad(),
                            contexto.lineaTiempo().aMilisegundos(pendiente.getLlegada())));
                }
            }
        }
        boolean terminada = recorridoTerminado(vehiculo, transito, minuto);
        Almacen origen = transito == null ? vehiculo.getPosicion()
                : terminada ? transito.getDestino() : transito.getOrigen();
        EstadoVehiculo estado = terminada ? EstadoVehiculo.DISPONIBLE_EN_ALMACEN : vehiculo.getEstado();
        AveriaEnCurso averia = vehiculo.getEstado() == EstadoVehiculo.AVERIADA
                ? contexto.averias().get(vehiculo.getId()) : null;
        return new UnidadEnMapa(vehiculo.getId(), contexto.codigosFlota().codigo(vehiculo),
                NomenclaturaOperacion.tipoUnidad(vehiculo.getTipo()), vehiculo.getCapacidad(), carga,
                (double) carga / vehiculo.getCapacidad(), vehiculo.getVelocidad(),
                estado.name(), NomenclaturaOperacion.codigoAlmacen(origen), ubicacion, tramoEnCurso,
                rutaRestante, paradas, averia, distanciaRuta);
    }

    /**
     * El motor libera las unidades solo en los pasos Sa: entre su llegada y el paso siguiente (hasta 30 minutos
     * simulados) una unidad sigue EN_RUTA aunque ya este quieta en su almacen de destino. Para la vista ya esta
     * disponible ahi; si no, se dibuja en el mapa como si esperara salir.
     *
     * @param vehiculo unidad
     * @param transito su registro en transito, o null si no esta en ruta
     * @param minuto   minuto simulado actual
     * @return verdadero si la unidad termino su recorrido y solo espera a que el motor la libere
     */
    static boolean recorridoTerminado(Vehiculo vehiculo, UnidadEnTransito transito, double minuto) {
        return transito != null && vehiculo.getEstado() == EstadoVehiculo.EN_RUTA && minuto >= transito.getLibreEn();
    }

    private TramoEnCurso construirTramo(Tramo tramo, LineaTiempo lineaTiempo) {
        // Sin pedido: el retorno, la detencion por averia y la parte ya recorrida de un viaje interrumpido.
        String pedido = tramo.getIdPedido() == Tramo.SIN_PEDIDO ? null
                : NomenclaturaOperacion.codigoPedido(tramo.getIdPedido());
        return new TramoEnCurso(tramo.getTipo().name(), RecorridoCamino.coordenada(tramo.getOrigen()),
                RecorridoCamino.coordenada(tramo.getDestino()), lineaTiempo.aMilisegundos(tramo.getSalida()),
                lineaTiempo.aMilisegundos(tramo.getLlegada()), pedido,
                tramo.getCamino().stream().map(RecorridoCamino::coordenada).toList(),
                tramo.getPausas().stream().map(pausa -> new PausaEnTramo(lineaTiempo.aMilisegundos(pausa.inicio()),
                        lineaTiempo.aMilisegundos(pausa.fin()))).toList());
    }

    private AlmacenEnMapa construirAlmacen(Almacen almacen, RangosSemaforo rangos) {
        if (almacen.esIlimitado()) {
            return new AlmacenEnMapa(almacen.getId(), NomenclaturaOperacion.codigoAlmacen(almacen),
                    NomenclaturaOperacion.nombreAlmacen(almacen),
                    RecorridoCamino.coordenada(almacen.getUbicacion()), null, null, true, null);
        }
        return new AlmacenEnMapa(almacen.getId(), NomenclaturaOperacion.codigoAlmacen(almacen),
                NomenclaturaOperacion.nombreAlmacen(almacen), RecorridoCamino.coordenada(almacen.getUbicacion()),
                almacen.getCapacidadMaxima(), almacen.getStockDisponible(), false, nivelInventario(almacen, rangos));
    }

    /**
     * Semaforo de inventario de un almacen intermedio: stock disponible como fraccion de su capacidad.
     */
    private static String nivelInventario(Almacen almacen, RangosSemaforo rangos) {
        double fraccion = (double) almacen.getStockDisponible() / almacen.getCapacidadMaxima();
        return rangos.inventario().nivel(fraccion);
    }

    /**
     * Bloqueos vigentes y los que empiezan dentro de la ventana de anticipo. El cliente adelanta su reloj
     * entre dos instantaneas y prende o apaga cada bloqueo con ese mismo reloj, el de las unidades: si
     * solo recibiera los vigentes en el minuto de la instantanea, veria una unidad cruzar un bloqueo que ya
     * se levanto y que recien desaparece con la instantanea siguiente.
     */
    private static List<BloqueoEnMapa> bloqueosVisibles(List<Bloqueo> bloqueos, double minuto,
                                                        LineaTiempo lineaTiempo) {
        int instante = (int) Math.floor(minuto);
        int limiteAnticipo = instante + ANTICIPO_BLOQUEOS_MINUTOS;
        List<BloqueoEnMapa> vigentes = new ArrayList<>();
        for (int i = 0; i < bloqueos.size(); i++) {
            Bloqueo bloqueo = bloqueos.get(i);
            if (bloqueo.getInstanteFin() >= instante && bloqueo.getInstanteInicio() <= limiteAnticipo) {
                vigentes.add(new BloqueoEnMapa(i, bloqueo.getPolilinea().stream()
                        .map(RecorridoCamino::coordenada).toList(),
                        lineaTiempo.aMilisegundos(bloqueo.getInstanteInicio()),
                        lineaTiempo.aMilisegundos(bloqueo.getInstanteFin())));
            }
        }
        return vigentes;
    }
}
