package pe.pucp.paqtracker.modulos.pedidos.presentacion;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoRegistrarBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroBloqueo;
import java.io.IOException;

/**
 * API REST de los bloqueos de la operacion dia a dia: registro a mano y por archivo. Los bloqueos de una simulacion
 * se suben aparte, con el archivo, al crearla ({@code POST /api/archivos/bloqueos}).
 */
@RestController
@RequestMapping("/api/bloqueos")
public class ControladorBloqueos {

    private final CasoUsoRegistrarBloqueos casoUsoRegistrar;

    /**
     * @param casoUsoRegistrar registro de bloqueos en el dia a dia
     */
    public ControladorBloqueos(CasoUsoRegistrarBloqueos casoUsoRegistrar) {
        this.casoUsoRegistrar = casoUsoRegistrar;
    }

    /**
     * Registra un bloqueo en el dia a dia y replanifica de inmediato. Responde 400 si el bloqueo es invalido o ya
     * termino, y 409 si el dia a dia ya termino.
     *
     * @param solicitud vigencia y vertices del bloqueo
     * @return bloqueo registrado y el efecto de la replanificacion
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RespuestaRegistroBloqueos registrar(@Valid @RequestBody SolicitudRegistroBloqueo solicitud) {
        return casoUsoRegistrar.registrar(solicitud);
    }

    /**
     * Registra en el dia a dia todos los bloqueos de un archivo {@code bloqueo.AAAAMM.txt}, con sus minutos
     * contados desde el inicio del mes en curso. Si alguna linea es invalida no registra ninguna y devuelve los
     * errores por linea.
     *
     * @param archivo archivo de bloqueos
     * @return bloqueos registrados o errores por linea
     */
    @PostMapping("/archivo")
    public RespuestaRegistroBloqueos importar(@RequestParam("file") MultipartFile archivo) {
        try {
            return casoUsoRegistrar.importar(archivo.getBytes());
        } catch (IOException excepcion) {
            throw new SolicitudInvalidaException("No se pudo leer el archivo subido", excepcion);
        }
    }
}
