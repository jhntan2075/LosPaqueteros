package pe.pucp.paqtracker.modulos.pedidos.presentacion;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoConsultarDetallePedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoConsultarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarBloqueos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarMantenimiento;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoImportarPedidos;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoQuitarArchivoDeLote;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.casouso.CasoUsoRegistrarPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaDetallePedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaImportacion;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedido;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.RespuestaRegistroPedidosArchivo;
import pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto.SolicitudRegistroPedido;
import java.io.IOException;
import java.util.List;

/**
 * API REST del registro de pedidos: CU-01, CU-02 y CU-04, y el registro por archivo en el dia a dia.
 */
@RestController
@RequestMapping("/api")
public class ControladorPedidos {

    private final CasoUsoRegistrarPedido casoUsoRegistrar;
    private final CasoUsoImportarPedidos casoUsoImportar;
    private final CasoUsoImportarBloqueos casoUsoImportarBloqueos;
    private final CasoUsoImportarMantenimiento casoUsoImportarMantenimiento;
    private final CasoUsoConsultarPedidos casoUsoConsultar;
    private final CasoUsoConsultarDetallePedido casoUsoDetalle;
    private final CasoUsoQuitarArchivoDeLote casoUsoQuitar;

    /**
     * @param casoUsoRegistrar             CU-01
     * @param casoUsoImportar              CU-02
     * @param casoUsoImportarBloqueos      carga de bloqueos
     * @param casoUsoImportarMantenimiento carga de planes de mantenimiento para una simulacion
     * @param casoUsoConsultar             CU-04
     * @param casoUsoDetalle               CU-04, detalle con trazabilidad
     * @param casoUsoQuitar                quita un archivo de un lote ya subido
     */
    public ControladorPedidos(CasoUsoRegistrarPedido casoUsoRegistrar, CasoUsoImportarPedidos casoUsoImportar,
                              CasoUsoImportarBloqueos casoUsoImportarBloqueos,
                              CasoUsoImportarMantenimiento casoUsoImportarMantenimiento,
                              CasoUsoConsultarPedidos casoUsoConsultar, CasoUsoConsultarDetallePedido casoUsoDetalle,
                              CasoUsoQuitarArchivoDeLote casoUsoQuitar) {
        this.casoUsoRegistrar = casoUsoRegistrar;
        this.casoUsoImportar = casoUsoImportar;
        this.casoUsoImportarBloqueos = casoUsoImportarBloqueos;
        this.casoUsoImportarMantenimiento = casoUsoImportarMantenimiento;
        this.casoUsoConsultar = casoUsoConsultar;
        this.casoUsoDetalle = casoUsoDetalle;
        this.casoUsoQuitar = casoUsoQuitar;
    }

    /**
     * @param solicitud datos del pedido
     * @return pedido registrado en la operacion dia a dia, con el efecto de la replanificacion
     */
    @PostMapping("/pedidos")
    @ResponseStatus(HttpStatus.CREATED)
    public RespuestaRegistroPedido registrar(@Valid @RequestBody SolicitudRegistroPedido solicitud) {
        return casoUsoRegistrar.ejecutar(solicitud);
    }

    /**
     * Registra en la operacion dia a dia todos los pedidos de un archivo, con la hora actual del reloj y una sola
     * replanificacion (ronda 2 de la prueba del dia a dia). Si una linea es invalida no registra ninguna y
     * devuelve los errores por linea.
     *
     * @param archivo archivo con el formato del curso, ddDhhHmmM:x,y,cliente,cantidad,plazoHoras
     * @return pedidos registrados o errores por linea
     */
    @PostMapping("/pedidos/archivo")
    public RespuestaRegistroPedidosArchivo registrarArchivo(@RequestParam("file") MultipartFile archivo) {
        return casoUsoRegistrar.importar(leer(archivo));
    }

    /**
     * @param ejecucionId ejecucion a consultar; por defecto la operacion dia a dia
     * @return pedidos con su estado
     */
    @GetMapping("/pedidos")
    public List<RespuestaPedido> consultar(
            @RequestParam(defaultValue = ServicioEjecucion.ID_DIA_A_DIA) String ejecucionId) {
        return casoUsoConsultar.ejecutar(ejecucionId);
    }

    /**
     * @param codigo      codigo del pedido, p. ej. P-00042
     * @param ejecucionId ejecucion a consultar; por defecto la operacion dia a dia
     * @return pedido con su trazabilidad
     */
    @GetMapping("/pedidos/{codigo}")
    public RespuestaDetallePedido detalle(@PathVariable String codigo,
            @RequestParam(defaultValue = ServicioEjecucion.ID_DIA_A_DIA) String ejecucionId) {
        return casoUsoDetalle.ejecutar(ejecucionId, codigo);
    }

    /**
     * @param archivo archivo ventas.YYYYMM.txt
     * @param mes     mes del archivo, YYYYMM
     * @param lote    lote ya subido al que se agrega este mes, o vacio para crear uno nuevo
     * @return registros validos y errores por linea
     */
    @PostMapping("/archivos/pedidos")
    public RespuestaImportacion importar(@RequestParam("file") MultipartFile archivo,
                                         @RequestParam("mes") String mes,
                                         @RequestParam(value = "lote", required = false) String lote) {
        return casoUsoImportar.ejecutar(mes, leer(archivo), vacioANulo(lote));
    }

    /**
     * @param archivo archivo bloqueo.YYMM.txt
     * @param mes     mes del archivo, YYYYMM
     * @param lote    lote ya subido al que se agrega este mes, o vacio para crear uno nuevo
     * @return bloqueos validos y errores por linea
     */
    @PostMapping("/archivos/bloqueos")
    public RespuestaImportacion importarBloqueos(@RequestParam("file") MultipartFile archivo,
                                                 @RequestParam("mes") String mes,
                                                 @RequestParam(value = "lote", required = false) String lote) {
        return casoUsoImportarBloqueos.ejecutar(mes, leer(archivo), vacioANulo(lote));
    }

    /**
     * Plan de mantenimiento preventivo opcional para una simulacion; se pueden subir varios archivos al mismo lote.
     *
     * @param archivo archivo mant.preventivo*.txt, lineas aaaammdd:TA01
     * @param lote    lote ya subido al que se agrega este archivo, o vacio para crear uno nuevo
     * @return intervenciones validas y errores por linea
     */
    @PostMapping("/archivos/mantenimiento")
    public RespuestaImportacion importarMantenimiento(@RequestParam("file") MultipartFile archivo,
                                                      @RequestParam(value = "lote", required = false) String lote) {
        return casoUsoImportarMantenimiento.ejecutar(archivo.getOriginalFilename(), leer(archivo), vacioANulo(lote));
    }

    /**
     * Quita del lote el archivo de pedidos de un mes; no falla si ya no estaba.
     *
     * @param lote lote ya subido
     * @param mes  mes del archivo, YYYYMM
     */
    @DeleteMapping("/archivos/pedidos/{lote}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void quitarPedidos(@PathVariable String lote, @RequestParam("mes") String mes) {
        casoUsoQuitar.quitarPedidos(lote, mes);
    }

    /**
     * Quita del lote el archivo de bloqueos de un mes; no falla si ya no estaba.
     *
     * @param lote lote ya subido
     * @param mes  mes del archivo, YYYYMM
     */
    @DeleteMapping("/archivos/bloqueos/{lote}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void quitarBloqueos(@PathVariable String lote, @RequestParam("mes") String mes) {
        casoUsoQuitar.quitarBloqueos(lote, mes);
    }

    /**
     * Quita del lote un plan de mantenimiento; no falla si ya no estaba.
     *
     * @param lote    lote ya subido
     * @param archivo nombre del archivo, tal como se subio
     */
    @DeleteMapping("/archivos/mantenimiento/{lote}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void quitarMantenimiento(@PathVariable String lote, @RequestParam("archivo") String archivo) {
        casoUsoQuitar.quitarMantenimiento(lote, archivo);
    }

    private static String vacioANulo(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    private static byte[] leer(MultipartFile archivo) {
        try {
            return archivo.getBytes();
        } catch (IOException excepcion) {
            throw new SolicitudInvalidaException("No se pudo leer el archivo subido", excepcion);
        }
    }
}
