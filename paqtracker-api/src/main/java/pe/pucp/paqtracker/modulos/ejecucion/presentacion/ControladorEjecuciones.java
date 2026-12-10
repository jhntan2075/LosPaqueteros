package pe.pucp.paqtracker.modulos.ejecucion.presentacion;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoControlarEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarColapso;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarDiaADia;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.casouso.CasoUsoEjecutarSimulacionPeriodo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.InformeEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PlanEstable;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.PuntoPlanificacion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.SolicitudCreacionEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.VelocidadSimulacion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ServicioEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import java.util.List;

/**
 * API REST de las ejecuciones. El estado en vivo no se consulta por aqui de forma periodica: se
 * difunde por STOMP; {@code GET /estado} solo sirve para quien se conecta tarde.
 */
@RestController
@RequestMapping("/api/ejecuciones")
public class ControladorEjecuciones {

    private final CasoUsoEjecutarSimulacionPeriodo casoUsoPeriodo;
    private final CasoUsoEjecutarColapso casoUsoColapso;
    private final CasoUsoControlarEjecucion casoUsoControlar;
    private final ServicioEjecucion servicioEjecucion;
    private final CasoUsoEjecutarDiaADia casoUsoDiaADia;

    /**
     * @param casoUsoPeriodo    CU-16
     * @param casoUsoColapso    CU-17
     * @param casoUsoControlar  control del reloj
     * @param servicioEjecucion consultas
     * @param casoUsoDiaADia    CU-15, para reiniciar la operacion con los parametros vigentes
     */
    public ControladorEjecuciones(CasoUsoEjecutarSimulacionPeriodo casoUsoPeriodo,
                                  CasoUsoEjecutarColapso casoUsoColapso,
                                  CasoUsoControlarEjecucion casoUsoControlar, ServicioEjecucion servicioEjecucion,
                                  CasoUsoEjecutarDiaADia casoUsoDiaADia) {
        this.casoUsoPeriodo = casoUsoPeriodo;
        this.casoUsoColapso = casoUsoColapso;
        this.casoUsoControlar = casoUsoControlar;
        this.servicioEjecucion = servicioEjecucion;
        this.casoUsoDiaADia = casoUsoDiaADia;
    }

    /**
     * Reinicia la operacion dia a dia desde el instante actual con los parametros del dominio vigentes.
     * Los pedidos registrados a mano se conservan y se replanifican.
     *
     * @return la ejecucion dia a dia nueva
     */
    @PostMapping("/" + ServicioEjecucion.ID_DIA_A_DIA + "/reiniciar")
    public RespuestaEjecucion reiniciarDiaADia() {
        return casoUsoDiaADia.reiniciar();
    }

    /**
     * @return todas las ejecuciones de esta instancia
     */
    @GetMapping
    public List<RespuestaEjecucion> listar() {
        return servicioEjecucion.listar();
    }

    /**
     * Crea una simulacion de periodo o hasta el colapso. La operacion dia a dia no se crea: arranca
     * sola con la API.
     *
     * @param solicitud escenario, fecha de inicio, dias y algoritmo
     * @return ejecucion creada, en estado CONFIGURADA
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RespuestaEjecucion crear(@Valid @RequestBody SolicitudCreacionEjecucion solicitud) {
        TipoEscenario tipo = interpretarTipo(solicitud.tipoEscenario());
        return switch (tipo) {
            case SIMULACION_PERIODO -> casoUsoPeriodo.ejecutar(solicitud);
            case COLAPSO_LOGISTICO -> casoUsoColapso.ejecutar(solicitud);
            case DIA_A_DIA -> throw new SolicitudInvalidaException(
                    "La operación día a día ya está en curso con id " + ServicioEjecucion.ID_DIA_A_DIA);
        };
    }

    /**
     * @param id identificador de la ejecucion
     * @return resumen de la ejecucion
     */
    @GetMapping("/{id}")
    public RespuestaEjecucion consultar(@PathVariable String id) {
        return servicioEjecucion.consultar(id);
    }

    /**
     * Datos unificados para generar el informe de la simulacion en PDF (tanto para ejecuciones en vivo
     * como para ejecuciones guardadas).
     *
     * @param id identificador de la ejecucion
     * @return informe completo
     */
    @GetMapping("/{id}/informe")
    public InformeEjecucion informe(@PathVariable String id) {
        return servicioEjecucion.informe(id);
    }

    /**
     * @param id identificador de la ejecucion
     * @return ultima instantanea difundida
     */
    @GetMapping("/{id}/estado")
    public MensajeEstadoEjecucion estado(@PathVariable String id) {
        return servicioEjecucion.instantanea(id);
    }

    /**
     * Bitacora de quien se conecta tarde: los eventos ya difundidos; los siguientes llegan por STOMP.
     *
     * @param id identificador de la ejecucion
     * @return eventos ya difundidos, el mas reciente primero
     */
    @GetMapping("/{id}/eventos")
    public List<MensajeEventoEjecucion> eventos(@PathVariable String id) {
        return servicioEjecucion.eventos(id);
    }

    /**
     * Ultima planificacion estable (G08-G10): rutas vigentes por unidad tras la ultima planificacion que termino
     * sin colapso. Sirve para el reporte al terminar la simulacion, al colapsar y al cerrar el dia a dia.
     *
     * @param id identificador de la ejecucion
     * @return plan estable; 404 si la ejecucion aun no planifico
     */
    @GetMapping("/{id}/plan-estable")
    public PlanEstable planEstable(@PathVariable String id) {
        return servicioEjecucion.planEstable(id);
    }

    /**
     * Historial de planificaciones de la ejecucion (pedidos en espera, unidades en ruta y Ta de cada una), para
     * los graficos del informe de la corrida. Solo existe mientras la ejecucion esta en memoria.
     *
     * @param id identificador de la ejecucion
     * @return un punto por planificacion, en orden de tiempo
     */
    @GetMapping("/{id}/planificaciones")
    public List<PuntoPlanificacion> planificaciones(@PathVariable String id) {
        return servicioEjecucion.planificaciones(id);
    }

    /**
     * @param id identificador de la ejecucion
     * @return ejecucion en curso
     */
    @PostMapping("/{id}/iniciar")
    public RespuestaEjecucion iniciar(@PathVariable String id) {
        return casoUsoControlar.ejecutar(id, CasoUsoControlarEjecucion.Accion.INICIAR);
    }

    /**
     * @param id identificador de la ejecucion
     * @return ejecucion pausada
     */
    @PostMapping("/{id}/pausar")
    public RespuestaEjecucion pausar(@PathVariable String id) {
        return casoUsoControlar.ejecutar(id, CasoUsoControlarEjecucion.Accion.PAUSAR);
    }

    /**
     * @param id identificador de la ejecucion
     * @return ejecucion finalizada
     */
    @PostMapping("/{id}/detener")
    public RespuestaEjecucion detener(@PathVariable String id) {
        return casoUsoControlar.ejecutar(id, CasoUsoControlarEjecucion.Accion.DETENER);
    }

    /**
     * Cambia la velocidad del reloj simulado de una simulacion en curso o pausada.
     *
     * @param id        identificador de la ejecucion
     * @param velocidad factor k nuevo, uno de {@link VelocidadSimulacion#PERMITIDAS}
     * @return ejecucion con su velocidad nueva
     */
    @PostMapping("/{id}/velocidad")
    public RespuestaEjecucion cambiarVelocidad(@PathVariable String id, @RequestBody VelocidadSimulacion velocidad) {
        return casoUsoControlar.cambiarVelocidad(id, velocidad.factorAceleracion());
    }

    private static TipoEscenario interpretarTipo(String tipo) {
        try {
            return TipoEscenario.valueOf(tipo);
        } catch (IllegalArgumentException excepcion) {
            throw new SolicitudInvalidaException("Tipo de escenario desconocido: " + tipo
                    + " (use SIMULACION_PERIODO o COLAPSO_LOGISTICO)", excepcion);
        }
    }
}
