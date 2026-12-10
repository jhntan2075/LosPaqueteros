package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.configuracion.dominio.RangosSemaforo;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Datos para crear una simulacion de periodo (CU-16) o hasta el colapso (CU-17).
 *
 * @param tipoEscenario SIMULACION_PERIODO o COLAPSO_LOGISTICO
 * @param fechaInicio   primer dia simulado; se leen las ventas y bloqueos desde ese dia
 * @param dias          dias del periodo (solo para SIMULACION_PERIODO; por defecto 5)
 * @param algoritmo     GA o IACO (por defecto el configurado)
 * @param flota         composicion de la flota (por defecto la del dominio: 10 autos, 15 motos, 12 bicicletas)
 * @param horaInicio    hora del primer dia en la que arranca el reloj (por defecto 00:00)
 * @param lotePedidos   lote de los archivos de pedidos subidos para esta corrida (POST /api/archivos/pedidos);
 *                      obligatorio, porque el sistema no trae pedidos precargados
 * @param factorAceleracion velocidad k elegida, una de {@link VelocidadSimulacion#PERMITIDAS}; null para la
 *                          configurada del escenario
 * @param loteBloqueos  lote del archivo de bloqueos subido para esta corrida (POST /api/archivos/bloqueos), o null
 *                      para simular sin bloqueos subidos
 * @param loteMantenimiento lote de los archivos de mantenimiento preventivo subidos para esta corrida
 *                          (POST /api/archivos/mantenimiento), o null para simular sin mantenimientos
 * @param rangosSemaforo rangos del semaforo propios de esta simulacion (holgura, stock y carga); null para copiar
 *                       los globales vigentes al crearla. Se validan con las mismas reglas que los globales
 * @param nombre         nombre opcional elegido por el operador para identificar la corrida; si es null o en blanco,
 *                       el servidor genera uno a partir del escenario y el inicio
 */
public record SolicitudCreacionEjecucion(@NotNull String tipoEscenario, @NotNull LocalDate fechaInicio,
                                         @Positive Integer dias, String algoritmo, @Valid ComposicionFlota flota,
                                         LocalTime horaInicio, String lotePedidos, Double factorAceleracion,
                                         String loteBloqueos, String loteMantenimiento,
                                         @Valid RangosSemaforoApi rangosSemaforo,
                                         @Size(max = 120) String nombre) {

    /**
     * Solicitud sin nombre propio: el servidor genera el nombre por defecto.
     */
    public SolicitudCreacionEjecucion(String tipoEscenario, LocalDate fechaInicio, Integer dias, String algoritmo,
                                      ComposicionFlota flota, LocalTime horaInicio, String lotePedidos,
                                      Double factorAceleracion, String loteBloqueos, String loteMantenimiento,
                                      RangosSemaforoApi rangosSemaforo) {
        this(tipoEscenario, fechaInicio, dias, algoritmo, flota, horaInicio, lotePedidos, factorAceleracion,
                loteBloqueos, loteMantenimiento, rangosSemaforo, null);
    }

    /**
     * Solicitud sin velocidad elegida ni bloqueos subidos: se usa la velocidad configurada del escenario.
     */
    public SolicitudCreacionEjecucion(String tipoEscenario, LocalDate fechaInicio, Integer dias, String algoritmo,
                                      ComposicionFlota flota, LocalTime horaInicio, String lotePedidos) {
        this(tipoEscenario, fechaInicio, dias, algoritmo, flota, horaInicio, lotePedidos, null, null, null, null);
    }

    /**
     * Solicitud sin plan de mantenimiento subido: la simulacion no tiene mantenimientos.
     */
    public SolicitudCreacionEjecucion(String tipoEscenario, LocalDate fechaInicio, Integer dias, String algoritmo,
                                      ComposicionFlota flota, LocalTime horaInicio, String lotePedidos,
                                      Double factorAceleracion, String loteBloqueos) {
        this(tipoEscenario, fechaInicio, dias, algoritmo, flota, horaInicio, lotePedidos, factorAceleracion,
                loteBloqueos, null, null);
    }

    /**
     * Solicitud con mantenimiento subido pero sin rangos propios: la simulacion copia los globales vigentes.
     */
    public SolicitudCreacionEjecucion(String tipoEscenario, LocalDate fechaInicio, Integer dias, String algoritmo,
                                      ComposicionFlota flota, LocalTime horaInicio, String lotePedidos,
                                      Double factorAceleracion, String loteBloqueos, String loteMantenimiento) {
        this(tipoEscenario, fechaInicio, dias, algoritmo, flota, horaInicio, lotePedidos, factorAceleracion,
                loteBloqueos, loteMantenimiento, null);
    }

    /**
     * @return los rangos pedidos, validados, o null si la simulacion copia los globales
     * @throws pe.pucp.paqtracker.comun.excepcion.SolicitudInvalidaException si los umbrales no son coherentes
     */
    public RangosSemaforo rangosPropios() {
        return rangosSemaforo == null ? null : rangosSemaforo.aDominio();
    }

    /**
     * @param porDefecto factor configurado del escenario
     * @return la velocidad elegida, validada, o la configurada si no se eligio
     */
    public double factorOPorDefecto(double porDefecto) {
        return factorAceleracion == null ? porDefecto : VelocidadSimulacion.validar(factorAceleracion);
    }

    /**
     * @return la flota pedida, o la del dominio si no se indico
     */
    public ComposicionFlota flotaOPorDefecto() {
        return flota == null ? ComposicionFlota.porDefecto() : flota;
    }

    /**
     * @return la hora de inicio pedida, o la medianoche si no se indico
     */
    public LocalTime horaInicioOMedianoche() {
        return horaInicio == null ? LocalTime.MIDNIGHT : horaInicio;
    }

    /**
     * @return "2026-01-05" o, si arranca a otra hora, "2026-01-05 08:30"
     */
    public String descripcionInicio() {
        LocalTime hora = horaInicioOMedianoche();
        return hora.equals(LocalTime.MIDNIGHT) ? fechaInicio.toString() : fechaInicio + " " + hora.withSecond(0).withNano(0);
    }

    /**
     * @param porDefecto nombre armado por el caso de uso cuando no se indico uno
     * @return nombre recortado y no vacio, o {@code porDefecto} si vino nulo o en blanco
     */
    public String nombreOPorDefecto(String porDefecto) {
        if (nombre == null || nombre.isBlank()) {
            return porDefecto;
        }
        String limpio = nombre.trim();
        return limpio.length() > 120 ? limpio.substring(0, 120) : limpio;
    }
}
