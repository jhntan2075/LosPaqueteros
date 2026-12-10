package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.mapeador;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.comun.configuracion.PropiedadesDominio;
import pe.pucp.paqtracker.comun.tiempo.LineaTiempo;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteRangosSemaforo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEstadoEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.InformeEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ParametrosEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.RespuestaEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.ResultadoGuardado;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.ConfiguracionMotor;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio.MotorEjecucion;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.RegistroEjecucion;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.time.ZoneId;

/**
 * Convierte un motor de ejecucion en su resumen para la API REST.
 */
@Component
public class MapeadorEjecucion {

    private static final String CAMPO_SEMAFORO = "semaforo";

    private final FuenteRangosSemaforo semaforo;
    private final JsonMapper json;
    private final ZoneId zona;

    /**
     * @param semaforo    rangos del semaforo globales vigentes, para el dia a dia
     * @param propiedades parametros de la operacion, con la zona horaria
     * @param json        lectura de los rangos que se guardaron con una ejecucion pasada
     */
    public MapeadorEjecucion(FuenteRangosSemaforo semaforo, PropiedadesDominio propiedades, JsonMapper json) {
        this.semaforo = semaforo;
        this.json = json;
        this.zona = ZoneId.of(propiedades.ejecucion().zonaHoraria());
    }

    /**
     * @param motor motor de la ejecucion
     * @return resumen con el reloj e indicadores de su ultima instantanea
     */
    public RespuestaEjecucion aRespuesta(MotorEjecucion motor) {
        ConfiguracionMotor configuracion = motor.getConfiguracion();
        MensajeEstadoEjecucion instantanea = motor.getUltimaInstantanea();
        RangosSemaforo propios = configuracion.rangosSemaforo();
        RangosSemaforo.CortesPorDebajo holgura = (propios == null ? semaforo.vigentes() : propios).holgura();
        ParametrosEjecucion parametros = new ParametrosEjecucion(configuracion.scSegundos(),
                configuracion.saMinutos(), motor.getFactorAceleracion(), holgura.rojo(), holgura.ambar());
        return new RespuestaEjecucion(configuracion.id(), configuracion.nombre(),
                configuracion.tipoEscenario().name(), motor.getEstado().name(), configuracion.algoritmo().name(),
                configuracion.fechaInicio(), configuracion.horaInicio(), configuracion.dias(),
                instantanea == null ? null : instantanea.relojSimuladoFormateado(),
                instantanea == null ? null : instantanea.relojRealFormateado(), parametros,
                instantanea == null ? null : instantanea.indicadores(), configuracion.flota(), false, null,
                propios == null ? null : RangosSemaforoApi.desde(propios));
    }

    /**
     * @param registro ejecucion guardada que ya no esta en memoria
     * @return resumen con su resultado; sin parametros de reloj ni indicadores en vivo
     */
    public RespuestaEjecucion aRespuesta(RegistroEjecucion registro) {
        String reloj = registro.relojAlcanzado() == null ? null
                : LineaTiempo.formatear(registro.relojAlcanzado().atZone(zona));
        return new RespuestaEjecucion(registro.id(), registro.nombre() == null ? registro.id() : registro.nombre(),
                registro.tipoEscenario().name(), registro.estado().name(), registro.algoritmo(),
                registro.fechaInicio(), registro.horaInicio(), registro.dias(), reloj, null, null, null,
                new ComposicionFlota(registro.autos(), registro.motos(), registro.bicicletas()), true,
                ResultadoGuardado.de(registro), rangosGuardados(registro.parametros()));
    }

    /**
     * @param motor motor de la ejecucion en memoria
     * @return datos unificados del informe de la simulacion en vivo
     */
    public InformeEjecucion informe(MotorEjecucion motor) {
        ConfiguracionMotor configuracion = motor.getConfiguracion();
        RangosSemaforo globales = semaforo.vigentes();
        MotorEjecucion.FotoInformeEnVivo foto = motor.consultarInforme(globales);
        RangosSemaforo propios = configuracion.rangosSemaforo();
        RangosSemaforo activos = propios == null ? globales : propios;
        ParametrosEjecucion parametros = new ParametrosEjecucion(configuracion.scSegundos(),
                configuracion.saMinutos(), motor.getFactorAceleracion(), activos.holgura().rojo(),
                activos.holgura().ambar());
        return new InformeEjecucion(configuracion.id(), configuracion.nombre(),
                configuracion.tipoEscenario().name(), motor.getEstado().name(), configuracion.algoritmo().name(),
                configuracion.fechaInicio(), configuracion.horaInicio(), configuracion.dias(),
                motor.getFactorAceleracion(), false, configuracion.flota(), parametros,
                RangosSemaforoApi.desde(activos), foto.metricas(), foto.metricas().tiempoComputoPromedioMs(),
                foto.ultimoTaMs(), foto.colapso(), foto.almacenes(), foto.tardios(), foto.plan(),
                foto.origenDatos(), foto.semilla(), foto.relojAlcanzado(),
                configuracion.creadaEn(), null);
    }

    /**
     * @param registro ejecucion guardada en base de datos
     * @return datos unificados del informe para una ejecucion historica
     */
    public InformeEjecucion informe(RegistroEjecucion registro) {
        return new InformeEjecucion(registro.id(), registro.nombre() == null ? registro.id() : registro.nombre(),
                registro.tipoEscenario().name(), registro.estado().name(), registro.algoritmo(),
                registro.fechaInicio(), registro.horaInicio(), registro.dias(), registro.factorAceleracion(), true,
                new ComposicionFlota(registro.autos(), registro.motos(), registro.bicicletas()), null,
                rangosGuardados(registro.parametros()), registro.resultado(),
                registro.resultado().tiempoComputoPromedioMs(), null, registro.colapso(),
                registro.almacenesCierre(), registro.pedidosTardios(), null, registro.origenDatos(),
                registro.semilla(), registro.relojAlcanzado(), registro.creadaEn(), registro.finalizadaEn());
    }

    /**
     * Rangos con los que corrio una ejecucion, tal como se guardaron junto a sus parametros.
     *
     * @param parametros JSON guardado con la ejecucion, o null
     * @return los rangos, o null si no se guardaron o no se pueden leer
     */
    private RangosSemaforoApi rangosGuardados(String parametros) {
        if (parametros == null) {
            return null;
        }
        try {
            JsonNode nodo = json.readTree(parametros).get(CAMPO_SEMAFORO);
            return nodo == null || nodo.isNull() ? null : json.treeToValue(nodo, RangosSemaforoApi.class);
        } catch (JacksonException excepcion) {
            return null;
        }
    }
}
