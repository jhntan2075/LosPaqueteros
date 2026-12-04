package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.lectura.CargadorPedidos;
import pe.pucp.paqtracker.lectura.ResultadoValidacion;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.PedidoEnMapa;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedido;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroPedidos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudPedidoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ConfiguracionMotor;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedidosArchivo;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.mapeador.MapeadorPedido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.OrigenPedido;
import pe.pucp.paqtracker.modulos.pedidos.dominio.PedidoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioPedido;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Implementa CU-01 Registrar pedido manualmente: valida el pedido contra el dominio, lo guarda y lo ingresa a la
 * operacion dia a dia en el instante actual (que replanifica de inmediato, CU-12). Se guarda primero para que
 * el pedido tenga en el motor el mismo id que en la base, que es con el que se retoma tras un reinicio.
 */
@Service
public class CasoUsoRegistrarPedido {

    private static final int MINUTOS_POR_HORA = 60;
    /** Tiempo de computo de un registro que no planifico. */
    private static final long SIN_COMPUTO = -1L;
    /** Largo de la columna pedido.cliente, igual que el limite de la solicitud manual. */
    private static final int LARGO_MAXIMO_CLIENTE = 80;
    /** Cliente de una linea del formato sin cliente. */
    private static final String CLIENTE_SIN_NOMBRE = "Sin cliente";

    private final ServicioEjecucion servicioEjecucion;
    private final RepositorioPedido repositorio;
    private final MapeadorPedido mapeador;
    private final Clock relojPared;

    /**
     * @param servicioEjecucion fachada de ejecucion
     * @param repositorio       persistencia de pedidos
     * @param mapeador          conversion a DTO
     * @param relojPared        reloj real
     */
    public CasoUsoRegistrarPedido(ServicioEjecucion servicioEjecucion, RepositorioPedido repositorio,
                                  MapeadorPedido mapeador, Clock relojPared) {
        this.servicioEjecucion = servicioEjecucion;
        this.repositorio = repositorio;
        this.mapeador = mapeador;
        this.relojPared = relojPared;
    }

    /**
     * @param solicitud datos del pedido
     * @return pedido con su estado tras la replanificacion
     * @throws SolicitudInvalidaException si el destino esta fuera de la malla, la cantidad excede la
     *                                    capacidad de un auto o el plazo excede el maximo
     */
    public RespuestaRegistroPedido ejecutar(SolicitudRegistroPedido solicitud) {
        validar(solicitud);
        PedidoRegistrado guardado = guardarProvisional(solicitud);
        ResultadoRegistroPedido resultado;
        try {
            resultado = servicioEjecucion.registrarPedido(ServicioEjecucion.ID_DIA_A_DIA,
                    enVivo(solicitud, guardado));
        } catch (RecursoNoEncontradoException | OperacionNoPermitidaException excepcion) {
            // La operacion no lo recibio: no debe quedar un pedido que nadie va a atender.
            repositorio.borrar(guardado.id());
            throw excepcion;
        }
        PedidoEnMapa pedido = resultado.pedido();
        repositorio.actualizarRegistro(guardado.id(), Instant.ofEpochMilli(pedido.registroMs()),
                Instant.ofEpochMilli(pedido.horaLimiteMs()));
        return new RespuestaRegistroPedido(resultado.ejecucionId(), mapeador.aRespuesta(pedido, solicitud.cliente()),
                resultado.replanifico(), resultado.tiempoComputoMs(), resultado.unidadesDespachadas());
    }

    /**
     * Registra en la operacion dia a dia todos los pedidos de un archivo con el formato del curso
     * ({@code ddDhhHmmM:x,y,cliente,cantidad,plazoHoras}). Todos entran con la hora actual del reloj, sin importar
     * la marca de tiempo de cada linea, y se replanifica una sola vez. Si una linea es invalida no se registra
     * ninguna y se devuelven los errores por linea.
     *
     * @param contenido archivo en UTF-8
     * @return pedidos registrados, o los errores por linea
     * @throws SolicitudInvalidaException    si el archivo no tiene lineas
     * @throws RecursoNoEncontradoException  si el dia a dia no existe
     * @throws OperacionNoPermitidaException si el dia a dia ya termino
     */
    public RespuestaRegistroPedidosArchivo importar(byte[] contenido) {
        List<String> lineas = contenido == null ? List.of()
                : new String(contenido, StandardCharsets.UTF_8).lines().toList();
        if (lineas.stream().allMatch(linea -> linea.isBlank() || linea.trim().startsWith("#"))) {
            throw new SolicitudInvalidaException("El archivo de pedidos esta vacio");
        }
        Map<Integer, String> errores = new TreeMap<>();
        List<SolicitudRegistroPedido> solicitudes = leerSolicitudes(lineas, errores);
        if (!errores.isEmpty()) {
            return new RespuestaRegistroPedidosArchivo(0, List.of(), false, SIN_COMPUTO, 0,
                    List.copyOf(errores.values()), List.copyOf(errores.keySet()));
        }
        List<PedidoRegistrado> guardados = solicitudes.stream().map(this::guardarProvisional).toList();
        List<SolicitudPedidoEnVivo> enVivo = new ArrayList<>();
        for (int i = 0; i < solicitudes.size(); i++) {
            enVivo.add(enVivo(solicitudes.get(i), guardados.get(i)));
        }
        ResultadoRegistroPedidos resultado;
        try {
            resultado = servicioEjecucion.registrarPedidos(ServicioEjecucion.ID_DIA_A_DIA, enVivo);
        } catch (RecursoNoEncontradoException | OperacionNoPermitidaException excepcion) {
            guardados.forEach(guardado -> repositorio.borrar(guardado.id()));
            throw excepcion;
        }
        for (int i = 0; i < guardados.size(); i++) {
            PedidoEnMapa pedido = resultado.pedidos().get(i);
            repositorio.actualizarRegistro(guardados.get(i).id(), Instant.ofEpochMilli(pedido.registroMs()),
                    Instant.ofEpochMilli(pedido.horaLimiteMs()));
        }
        return new RespuestaRegistroPedidosArchivo(guardados.size(),
                resultado.pedidos().stream().map(PedidoEnMapa::codigo).toList(), resultado.replanifico(),
                resultado.tiempoComputoMs(), resultado.unidadesDespachadas(), List.of(), List.of());
    }

    /** Lee cada linea con el formato del curso y las reglas del registro manual; anota los errores por linea. */
    private static List<SolicitudRegistroPedido> leerSolicitudes(List<String> lineas, Map<Integer, String> errores) {
        ResultadoValidacion validacion = CargadorPedidos.validar(lineas);
        for (int i = 0; i < validacion.getLineasInvalidas().size(); i++) {
            errores.put(validacion.getLineasInvalidas().get(i), validacion.getErrores().get(i));
        }
        List<SolicitudRegistroPedido> solicitudes = new ArrayList<>();
        for (int i = 0; i < lineas.size(); i++) {
            String linea = lineas.get(i).trim();
            int numero = i + 1;
            if (linea.isEmpty() || linea.startsWith("#") || errores.containsKey(numero)) {
                continue;
            }
            if (!linea.split(",")[0].contains(":")) {
                errores.put(numero, "Linea " + numero + ": use el formato del curso ddDhhHmmM:x,y,cliente,cantidad,"
                        + "plazo en horas");
                continue;
            }
            Pedido pedido = CargadorPedidos.leer(List.of(linea)).get(0);
            String cliente = pedido.getCliente() == null || pedido.getCliente().isBlank() ? CLIENTE_SIN_NOMBRE
                    : pedido.getCliente();
            SolicitudRegistroPedido solicitud = new SolicitudRegistroPedido(cliente, pedido.getDestino().getX(),
                    pedido.getDestino().getY(), pedido.getCantidad(), pedido.getPlazo() / MINUTOS_POR_HORA);
            String motivo = motivoInvalido(solicitud);
            if (motivo != null) {
                errores.put(numero, "Linea " + numero + ": " + motivo);
            } else {
                solicitudes.add(solicitud);
            }
        }
        return solicitudes;
    }

    private static SolicitudPedidoEnVivo enVivo(SolicitudRegistroPedido solicitud, PedidoRegistrado guardado) {
        return new SolicitudPedidoEnVivo(solicitud.x(), solicitud.y(), solicitud.cantidad(),
                solicitud.plazoHoras() * MINUTOS_POR_HORA, Math.toIntExact(guardado.id()), solicitud.cliente());
    }

    /**
     * Guarda el pedido con el reloj real como registro provisional; el motor fija el definitivo (el minuto del
     * reloj de la operacion) y se actualiza despues.
     */
    private PedidoRegistrado guardarProvisional(SolicitudRegistroPedido solicitud) {
        ZonedDateTime ahora = ZonedDateTime.now(relojPared);
        String ejecucionId = ConfiguracionMotor.idRegistroDiaADia(ServicioEjecucion.ID_DIA_A_DIA,
                ahora.toLocalDate().withDayOfMonth(1));
        Instant registro = ahora.toInstant();
        return repositorio.guardar(new PedidoRegistrado(null, OrigenPedido.MANUAL, null, null, null, ejecucionId,
                solicitud.cliente(), solicitud.x(), solicitud.y(), solicitud.cantidad(), solicitud.plazoHoras(),
                registro, registro.plus(Duration.ofHours(solicitud.plazoHoras())), null, 0));
    }

    private static void validar(SolicitudRegistroPedido solicitud) {
        String motivo = motivoInvalido(solicitud);
        if (motivo != null) {
            throw new SolicitudInvalidaException(motivo);
        }
    }

    /** Lo que el dominio no admite de un pedido; null si es valido. */
    private static String motivoInvalido(SolicitudRegistroPedido solicitud) {
        if (solicitud.x() > ConfiguracionDominio.MALLA_ANCHO || solicitud.y() > ConfiguracionDominio.MALLA_ALTO) {
            return "El destino (" + solicitud.x() + "," + solicitud.y() + ") esta fuera de la malla de "
                    + ConfiguracionDominio.MALLA_ANCHO + "x" + ConfiguracionDominio.MALLA_ALTO + " km";
        }
        if (solicitud.plazoHoras() * MINUTOS_POR_HORA > ConfiguracionDominio.PLAZO_MAXIMO_MINUTOS) {
            return "El plazo máximo es de " + ConfiguracionDominio.PLAZO_MAXIMO_MINUTOS / MINUTOS_POR_HORA + " h: "
                    + solicitud.plazoHoras();
        }
        if (solicitud.cliente().length() > LARGO_MAXIMO_CLIENTE) {
            return "El cliente tiene más de " + LARGO_MAXIMO_CLIENTE + " caracteres";
        }
        return null;
    }
}
