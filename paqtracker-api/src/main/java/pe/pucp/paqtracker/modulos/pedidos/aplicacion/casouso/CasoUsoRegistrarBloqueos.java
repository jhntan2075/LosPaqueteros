package pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso;

import org.springframework.stereotype.Service;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.RecursoNoEncontradoException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.lectura.CargadorBloqueos;
import pe.pucp.paqtracker.lectura.ResultadoValidacion;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoRegistroBloqueos;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudBloqueoEnVivo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PuertoBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroBloqueo;
import pe.pucp.paqtracker.modulos.pedidos.dominio.BloqueoRegistrado;
import pe.pucp.paqtracker.modulos.pedidos.dominio.RepositorioBloqueo;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Registra bloqueos en la operacion dia a dia, a mano o con un archivo {@code bloqueo.AAAAMM.txt} (paso 1 de la
 * prueba del dia a dia del curso). Los bloqueos entran al motor en el acto, que replanifica, y despues se guardan
 * en la base con el lote {@link PuertoBloqueos#LOTE_DIA_A_DIA} para que un reinicio de la API los recupere. Las
 * lineas del archivo cuentan sus minutos desde el inicio del mes en curso del dia a dia, sin importar el mes del
 * nombre del archivo. Un archivo con alguna linea invalida no registra nada.
 */
@Service
public class CasoUsoRegistrarBloqueos {

    private static final int SEGUNDOS_POR_MINUTO = 60;
    private static final DateTimeFormatter FORMATO_MES = DateTimeFormatter.ofPattern("yyyyMM");

    private final ServicioEjecucion servicioEjecucion;
    private final RepositorioBloqueo repositorio;

    /**
     * @param servicioEjecucion fachada de ejecucion
     * @param repositorio       persistencia de bloqueos
     */
    public CasoUsoRegistrarBloqueos(ServicioEjecucion servicioEjecucion, RepositorioBloqueo repositorio) {
        this.servicioEjecucion = servicioEjecucion;
        this.repositorio = repositorio;
    }

    /**
     * @param solicitud vigencia y vertices del bloqueo
     * @return bloqueo registrado y el efecto de la replanificacion
     * @throws SolicitudInvalidaException    si el fin no es posterior al inicio o el bloqueo es invalido
     * @throws RecursoNoEncontradoException  si el dia a dia no existe
     * @throws OperacionNoPermitidaException si el dia a dia ya termino
     */
    public RespuestaRegistroBloqueos registrar(SolicitudRegistroBloqueo solicitud) {
        if (solicitud.finMs() <= solicitud.inicioMs()) {
            throw new SolicitudInvalidaException("El fin del bloqueo debe ser posterior a su inicio");
        }
        ZonedDateTime cero = servicioEjecucion.minutoCero(ServicioEjecucion.ID_DIA_A_DIA);
        String puntos = solicitud.puntos().stream().map(punto -> punto.x() + "," + punto.y())
                .collect(Collectors.joining(","));
        SolicitudBloqueoEnVivo bloqueo = new SolicitudBloqueoEnVivo(minutoDesde(cero, solicitud.inicioMs()),
                minutoDesde(cero, solicitud.finMs()), puntos);
        return registrarYGuardar(List.of(bloqueo));
    }

    /**
     * @param contenido archivo de bloqueos, en UTF-8, con lineas {@code ##d##h##m-##d##h##m:x1,y1,x2,y2[,...]}
     * @return bloqueos registrados, o los errores por linea si el archivo tiene alguno
     * @throws SolicitudInvalidaException    si el archivo esta vacio
     * @throws RecursoNoEncontradoException  si el dia a dia no existe
     * @throws OperacionNoPermitidaException si el dia a dia ya termino
     */
    public RespuestaRegistroBloqueos importar(byte[] contenido) {
        List<String> lineas = contenido == null ? List.of()
                : new String(contenido, StandardCharsets.UTF_8).lines().map(String::trim)
                        .filter(linea -> !linea.isEmpty()).toList();
        if (lineas.isEmpty()) {
            throw new SolicitudInvalidaException("El archivo de bloqueos esta vacio");
        }
        ResultadoValidacion validacion = CargadorBloqueos.validar(lineas);
        if (!validacion.esValido()) {
            return new RespuestaRegistroBloqueos(0, false, 0, validacion.getErrores(),
                    validacion.getLineasInvalidas());
        }
        List<SolicitudBloqueoEnVivo> bloqueos = new ArrayList<>();
        for (String linea : lineas) {
            Bloqueo bloqueo = CargadorBloqueos.leerLinea(linea);
            String puntos = linea.substring(linea.indexOf(':') + 1).replace(" ", "");
            bloqueos.add(new SolicitudBloqueoEnVivo(bloqueo.getInstanteInicio(), bloqueo.getInstanteFin(), puntos));
        }
        return registrarYGuardar(bloqueos);
    }

    private RespuestaRegistroBloqueos registrarYGuardar(List<SolicitudBloqueoEnVivo> bloqueos) {
        ResultadoRegistroBloqueos resultado = servicioEjecucion.registrarBloqueos(ServicioEjecucion.ID_DIA_A_DIA,
                bloqueos);
        String mes = resultado.mes().format(FORMATO_MES);
        int orden = repositorio.listarDelLote(PuertoBloqueos.LOTE_DIA_A_DIA).size();
        List<BloqueoRegistrado> registros = new ArrayList<>();
        for (SolicitudBloqueoEnVivo bloqueo : resultado.bloqueos()) {
            registros.add(new BloqueoRegistrado(PuertoBloqueos.LOTE_DIA_A_DIA, mes, ++orden, bloqueo.inicioMinuto(),
                    bloqueo.finMinuto(), bloqueo.puntos()));
        }
        repositorio.guardarTodos(registros);
        // Vinculado al dia a dia, el arranque no lo borra como un lote de simulacion sin usar.
        repositorio.vincularLote(PuertoBloqueos.LOTE_DIA_A_DIA, ServicioEjecucion.ID_DIA_A_DIA);
        return new RespuestaRegistroBloqueos(registros.size(), resultado.replanifico(),
                resultado.rutasRecalculadas(), List.of(), List.of());
    }

    private static int minutoDesde(ZonedDateTime cero, long epochMs) {
        long segundos = Duration.between(cero.toInstant(), Instant.ofEpochMilli(epochMs)).getSeconds();
        return Math.toIntExact(Math.floorDiv(segundos, SEGUNDOS_POR_MINUTO));
    }
}
