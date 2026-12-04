package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.springframework.stereotype.Component;
import pe.pucp.paqtracker.comun.configuracion.PropiedadesDominio;
import pe.pucp.paqtracker.comun.excepcion.OperacionNoPermitidaException;
import pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException;
import pe.pucp.paqtracker.modulos.configuracion.dominio.FuenteRangosSemaforo;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto.DatosEscenario;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.TipoEscenario;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import pe.pucp.paqtracker.modulos.planificacion.dominio.AlgoritmoPlanificacion;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Alta comun de una ejecucion: valida el cupo de simulaciones, arma el motor, lo registra y difunde
 * su primera instantanea. Lo comparten los casos de uso CU-15, CU-16 y CU-17.
 */
@Component
public class CreadorEjecucion {

    private final FabricaMotorEjecucion fabrica;
    private final RegistroEjecuciones registro;
    private final PropiedadesDominio.Ejecucion parametros;
    private final Clock relojPared;
    private final FuenteRangosSemaforo semaforoGlobal;

    /**
     * @param fabrica        fabrica de motores
     * @param registro       motores en memoria
     * @param propiedades    parametros de la operacion
     * @param relojPared     reloj real
     * @param semaforoGlobal rangos globales vigentes, que una simulacion copia si no pide los suyos
     */
    public CreadorEjecucion(FabricaMotorEjecucion fabrica, RegistroEjecuciones registro,
                            PropiedadesDominio propiedades, Clock relojPared, FuenteRangosSemaforo semaforoGlobal) {
        this.fabrica = fabrica;
        this.registro = registro;
        this.parametros = propiedades.ejecucion();
        this.relojPared = relojPared;
        this.semaforoGlobal = semaforoGlobal;
    }

    /**
     * @param id                identificador de la ejecucion
     * @param nombre            nombre visible
     * @param tipo              escenario
     * @param algoritmo         metaheuristica
     * @param fechaInicio       primer dia del horizonte
     * @param horaInicio        hora del primer dia en la que arranca el reloj
     * @param dias              dias del horizonte
     * @param factorAceleracion factor k
     * @param datos             pedidos, bloqueos y linea de tiempo
     * @param flota             composicion de la flota
     * @return motor registrado y preparado, en estado CONFIGURADA
     * @throws OperacionNoPermitidaException si ya se alcanzo el maximo de simulaciones simultaneas
     * @throws SolicitudInvalidaException    si la flota esta vacia
     */
    public MotorEjecucion crear(String id, String nombre, TipoEscenario tipo, AlgoritmoPlanificacion algoritmo,
                                LocalDate fechaInicio, LocalTime horaInicio, int dias, double factorAceleracion,
                                DatosEscenario datos,
                                ComposicionFlota flota) {
        return crear(id, nombre, tipo, algoritmo, fechaInicio, horaInicio, dias, factorAceleracion, datos, flota, null);
    }

    /**
     * Igual que el alta comun, pero sin horizonte fijo si se da de donde salen los tramos siguientes: la
     * ejecucion carga un tramo de {@code dias} dias cada vez que se acerca a su fin.
     *
     * @param tramos de donde salen los tramos siguientes; null para un horizonte fijo
     * @return motor registrado y preparado, en estado CONFIGURADA
     * @see #crear(String, String, TipoEscenario, AlgoritmoPlanificacion, LocalDate, LocalTime, int, double,
     *      DatosEscenario, ComposicionFlota)
     */
    public MotorEjecucion crear(String id, String nombre, TipoEscenario tipo, AlgoritmoPlanificacion algoritmo,
                                LocalDate fechaInicio, LocalTime horaInicio, int dias, double factorAceleracion,
                                DatosEscenario datos, ComposicionFlota flota, FuenteTramos tramos) {
        return crear(id, nombre, tipo, algoritmo, fechaInicio, horaInicio, dias, factorAceleracion, datos, flota,
                tramos, null);
    }

    /**
     * Igual que el alta con tramos, y ademas fija los rangos del semaforo de la ejecucion. Cada simulacion lleva
     * los suyos, que no cambian aunque el operador modifique los globales; si no se piden, copia los globales
     * vigentes al crearse. El dia a dia no lleva rangos propios: sigue los globales.
     *
     * @param rangos rangos pedidos para la simulacion, o null para copiar los globales vigentes
     * @return motor registrado y preparado, en estado CONFIGURADA
     */
    public MotorEjecucion crear(String id, String nombre, TipoEscenario tipo, AlgoritmoPlanificacion algoritmo,
                                LocalDate fechaInicio, LocalTime horaInicio, int dias, double factorAceleracion,
                                DatosEscenario datos, ComposicionFlota flota, FuenteTramos tramos,
                                RangosSemaforo rangos) {
        validarFlota(flota);
        if (tipo != TipoEscenario.DIA_A_DIA && registro.contarSimulacionesActivas() >= parametros.maxSimultaneas()) {
            throw new OperacionNoPermitidaException("Ya hay " + parametros.maxSimultaneas()
                    + " simulaciones sin terminar; detenga una antes de crear otra");
        }
        RangosSemaforo propios = tipo == TipoEscenario.DIA_A_DIA ? null
                : rangos != null ? rangos : semaforoGlobal.vigentes();
        ConfiguracionMotor configuracion = new ConfiguracionMotor(id, nombre, tipo, algoritmo, fechaInicio, horaInicio, dias,
                factorAceleracion, parametros.scSegundos(), parametros.saMinutos(), parametros.maxPasosPorTick(),
                relojPared.instant(), flota, propios);
        MotorEjecucion motor = fabrica.crear(configuracion, datos, tipo == TipoEscenario.COLAPSO_LOGISTICO, tramos);
        motor.preparar();
        registro.agregar(motor);
        return motor;
    }

    private void validarFlota(ComposicionFlota flota) {
        if (flota.total() == 0) {
            throw new SolicitudInvalidaException("La flota debe tener al menos una unidad: autos=" + flota.autos()
                    + ", motos=" + flota.motos() + ", bicicletas=" + flota.bicicletas());
        }
    }
}
