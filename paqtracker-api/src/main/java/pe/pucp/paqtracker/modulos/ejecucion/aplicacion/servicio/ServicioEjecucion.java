package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.PedidoEnMapa;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.AveriaProgramada;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.EstimacionAveria;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.InformeEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DetallePedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PlanEstable;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PuntoPlanificacion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroBloqueos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudAveriaEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudBloqueoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudPedidoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.mapeador.MapeadorEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RepositorioEjecucion;
import java.time.Clock;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Fachada del modulo de ejecucion para consultas y para los demas modulos (el registro de pedidos
 * entra por aqui a la ejecucion en curso).
 */
@Service
public class ServicioEjecucion {

    /** Identificador fijo de la operacion dia a dia. */
    public static final String ID_DIA_A_DIA = "dia-a-dia";

    private final RegistroEjecuciones registro;
    private final MapeadorEjecucion mapeador;
    private final RepositorioEjecucion repositorio;
    private final Clock relojPared;

    /**
     * @param registro    motores en memoria
     * @param mapeador    conversion a DTO
     * @param repositorio persistencia de ejecuciones
     * @param relojPared  reloj real
     */
    public ServicioEjecucion(RegistroEjecuciones registro, MapeadorEjecucion mapeador,
                             RepositorioEjecucion repositorio, Clock relojPared) {
        this.registro = registro;
        this.mapeador = mapeador;
        this.repositorio = repositorio;
        this.relojPared = relojPared;
    }

    /**
     * Cierra en la base las ejecuciones que una instancia anterior de la API dejo sin terminar. Se
     * invoca al arrancar, antes de crear ejecuciones nuevas.
     *
     * @return cantidad de ejecuciones cerradas
     */
    public int cerrarInterrumpidas() {
        return repositorio.cerrarInterrumpidas(relojPared.instant());
    }

    /**
     * Las guardadas que ya no estan en memoria (corridas pasadas o de antes de un reinicio) van primero, como
     * historicas; despues las vivas.
     *
     * @return resumen de todas las ejecuciones, de la mas antigua a la mas nueva
     */
    public List<RespuestaEjecucion> listar() {
        List<MotorEjecucion> vivas = registro.listar();
        Set<String> enMemoria = vivas.stream().map(motor -> motor.getConfiguracion().idRegistro())
                .collect(Collectors.toSet());
        List<RespuestaEjecucion> todas = new ArrayList<>(repositorio.listar().stream()
                .filter(guardada -> !enMemoria.contains(guardada.id())).map(mapeador::aRespuesta).toList());
        vivas.stream().map(mapeador::aRespuesta).forEach(todas::add);
        return todas;
    }

    /**
     * @param id identificador de la ejecucion
     * @return resumen de la ejecucion; si ya no esta en memoria, el guardado (historica)
     * @throws RecursoNoEncontradoException si no esta en memoria ni guardada
     */
    public RespuestaEjecucion consultar(String id) {
        return registro.buscar(id).map(mapeador::aRespuesta)
                .or(() -> repositorio.buscar(id).map(mapeador::aRespuesta))
                .orElseThrow(() -> new RecursoNoEncontradoException("ejecución", id));
    }

    /**
     * @param id identificador de la ejecucion (en memoria o guardada)
     * @return datos unificados para el informe de la simulacion en PDF
     * @throws RecursoNoEncontradoException si no esta en memoria ni guardada
     */
    public InformeEjecucion informe(String id) {
        return registro.buscar(id).map(mapeador::informe)
                .or(() -> repositorio.buscar(id).map(mapeador::informe))
                .orElseThrow(() -> new RecursoNoEncontradoException("ejecución", id));
    }

    /**
     * @param id identificador de la ejecucion
     * @return ultima instantanea difundida, para quien se conecta tarde
     */
    public MensajeEstadoEjecucion instantanea(String id) {
        return registro.obtener(id).getUltimaInstantanea();
    }

    /**
     * @param id identificador de la ejecucion
     * @return eventos ya difundidos, el mas reciente primero, para quien se conecta tarde
     */
    public List<MensajeEventoEjecucion> eventos(String id) {
        return registro.obtener(id).getEventosRecientes();
    }

    /**
     * @param id        ejecucion en la que se registra el pedido
     * @param solicitud datos del pedido, ya validados
     * @return pedido con su estado tras la replanificacion
     */
    public ResultadoRegistroPedido registrarPedido(String id, SolicitudPedidoEnVivo solicitud) {
        return registro.obtener(id).registrarPedido(solicitud);
    }

    /**
     * @param id          ejecucion en la que se registran los pedidos
     * @param solicitudes datos de los pedidos, ya validados
     * @return pedidos con su estado tras una sola replanificacion
     */
    public ResultadoRegistroPedidos registrarPedidos(String id, List<SolicitudPedidoEnVivo> solicitudes) {
        return registro.obtener(id).registrarPedidos(solicitudes);
    }

    /**
     * @param id          ejecucion en la que se registran los bloqueos
     * @param solicitudes bloqueos en minutos de la linea de tiempo de la ejecucion
     * @return bloqueos registrados y el efecto de la replanificacion
     * @throws RecursoNoEncontradoException si la ejecucion no existe
     */
    public ResultadoRegistroBloqueos registrarBloqueos(String id, List<SolicitudBloqueoEnVivo> solicitudes) {
        return registro.obtener(id).registrarBloqueos(solicitudes);
    }

    /**
     * Fila de la tabla de ejecuciones de una ejecucion en memoria. En el dia a dia difiere del id en memoria: es la
     * fila del mes (dia-a-dia-AAAAMM), que es a la que apuntan las tablas que la referencian, como la de averias.
     *
     * @param id ejecucion en memoria
     * @return id de su fila en la base
     * @throws RecursoNoEncontradoException si la ejecucion no existe
     */
    public String idRegistro(String id) {
        return registro.obtener(id).getConfiguracion().idRegistro();
    }

    /**
     * @param id ejecucion
     * @return fecha y hora del minuto cero de su linea de tiempo; en el dia a dia, el inicio del mes
     * @throws RecursoNoEncontradoException si la ejecucion no existe
     */
    public ZonedDateTime minutoCero(String id) {
        return registro.obtener(id).getMinutoCero();
    }

    /**
     * @param id        ejecucion en la que se registra la averia
     * @param solicitud unidad y tipo de la averia
     * @return averia encolada en la agenda del motor, con su instante y su reincorporacion estimada
     * @throws RecursoNoEncontradoException si la ejecucion o la unidad no existen
     */
    public AveriaProgramada registrarAveria(String id, SolicitudAveriaEnVivo solicitud) {
        return registro.obtener(id).programarAveria(solicitud);
    }

    /**
     * @param id           ejecucion
     * @param codigoUnidad unidad cuya averia programada se deshace
     * @throws RecursoNoEncontradoException  si la ejecucion o la unidad no existen
     * @throws OperacionNoPermitidaException si la averia ya se aplico
     */
    public void cancelarAveria(String id, String codigoUnidad) {
        registro.obtener(id).cancelarAveria(codigoUnidad);
    }

    /**
     * @param id ejecucion
     * @return lo que pasaria si se registrara ahora una averia de cada tipo
     * @throws RecursoNoEncontradoException si la ejecucion no existe
     */
    public List<EstimacionAveria> estimarAverias(String id) {
        return registro.obtener(id).estimarAverias();
    }

    /**
     * @param id identificador de la ejecucion
     * @return ultima planificacion estable de la ejecucion (G08-G10)
     * @throws RecursoNoEncontradoException si la ejecucion no existe o aun no planifico
     */
    public PlanEstable planEstable(String id) {
        return registro.obtener(id).consultarPlanEstable()
                .orElseThrow(() -> new RecursoNoEncontradoException("planificación estable", "de la ejecución " + id));
    }

    /**
     * @param id identificador de la ejecucion
     * @return un punto por planificacion, para los graficos del informe; vacio si aun no planifico
     * @throws RecursoNoEncontradoException si la ejecucion no existe (o ya no esta en memoria)
     */
    public List<PuntoPlanificacion> planificaciones(String id) {
        return registro.obtener(id).consultarPlanificaciones();
    }

    /**
     * @param id identificador de la ejecucion
     * @return todos sus pedidos con su estado
     */
    public List<PedidoEnMapa> consultarPedidos(String id) {
        return registro.obtener(id).consultarPedidos();
    }

    /**
     * @param id       identificador de la ejecucion
     * @param idPedido identificador del pedido en la ejecucion
     * @return pedido con su trazabilidad
     * @throws RecursoNoEncontradoException si la ejecucion o el pedido no existen
     */
    public DetallePedido consultarPedido(String id, int idPedido) {
        return registro.obtener(id).consultarPedido(idPedido)
                .orElseThrow(() -> new RecursoNoEncontradoException("pedido", idPedido + " en la ejecución " + id));
    }
}
