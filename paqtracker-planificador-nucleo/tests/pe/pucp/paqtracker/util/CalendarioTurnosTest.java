package pe.pucp.paqtracker.util;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas unitarias de CalendarioTurnos. Verifican los limites de cada turno (07:00, 15:00, 23:00,
 * duracion 480 min) y la ventana flexible del refrigerio: empieza entre una hora despues del inicio del
 * turno y una hora antes de su fin, una vez por turno, y quien aun no comio tiene un limite de regreso.
 */
class CalendarioTurnosTest {

    /** Turno de 07:00 a 15:00 del primer dia, en minutos absolutos. */
    private static final int INICIO_TURNO = 420;
    private static final int EN_EL_TURNO = 500;
    private static final int PRIMER_INICIO = 480;
    private static final int ULTIMO_INICIO = 840;
    private static final int TURNO_SIGUIENTE = 900;

    @Test
    void turnoInicio_instanteEnMedioDeTurno_devuelveInicioDelTurnoVigente() {
        assertEquals(INICIO_TURNO, CalendarioTurnos.turnoInicio(EN_EL_TURNO));
    }

    @Test
    void turnoInicio_instanteAntesDelPrimerTurnoDelDia_devuelveTurnoNocturnoDelDiaAnterior() {
        assertEquals(-60, CalendarioTurnos.turnoInicio(100));
    }

    @Test
    void turnoFin_turnoDeLasSiete_terminaOchoHorasDespues() {
        assertEquals(TURNO_SIGUIENTE, CalendarioTurnos.turnoFin(EN_EL_TURNO));
    }

    @Test
    void ventanaRefrigerio_turnoDeLasSiete_vaDeLasOchoALasCatorce() {
        assertEquals(PRIMER_INICIO, CalendarioTurnos.primerInicioRefrigerio(EN_EL_TURNO));
        assertEquals(ULTIMO_INICIO, CalendarioTurnos.ultimoInicioRefrigerio(EN_EL_TURNO));
    }

    @Test
    void puedeTomarRefrigerio_unidadSinComer_soloDentroDeLaVentana() {
        Vehiculo unidad = unidad();

        assertFalse(CalendarioTurnos.puedeTomarRefrigerio(unidad, PRIMER_INICIO - 1));
        assertTrue(CalendarioTurnos.puedeTomarRefrigerio(unidad, PRIMER_INICIO));
        assertTrue(CalendarioTurnos.puedeTomarRefrigerio(unidad, ULTIMO_INICIO));
        assertFalse(CalendarioTurnos.puedeTomarRefrigerio(unidad, ULTIMO_INICIO + 1));
    }

    @Test
    void puedeTomarRefrigerio_yaComioEnElTurno_noVuelveAComerHastaElTurnoSiguiente() {
        Vehiculo unidad = unidad();
        unidad.iniciarRefrigerio(600, INICIO_TURNO);

        assertFalse(CalendarioTurnos.puedeTomarRefrigerio(unidad, 700));
        assertTrue(CalendarioTurnos.puedeTomarRefrigerio(unidad, TURNO_SIGUIENTE + 60));
    }

    @Test
    void iniciarRefrigerio_unidadLibre_quedaEnRefrigerioUnaHora() {
        Vehiculo unidad = unidad();
        unidad.iniciarRefrigerio(600, INICIO_TURNO);

        assertEquals(EstadoVehiculo.EN_REFRIGERIO, unidad.getEstado());
        assertEquals(600 + ConfiguracionDominio.MINUTOS_REFRIGERIO, unidad.getFinRefrigerio());
    }

    @Test
    void limiteRegreso_unidadSinComer_esElUltimoInicioDelRefrigerio() {
        assertEquals(ULTIMO_INICIO, CalendarioTurnos.limiteRegreso(unidad(), EN_EL_TURNO));
    }

    @Test
    void limiteRegreso_unidadQueYaComio_noTieneLimite() {
        Vehiculo unidad = unidad();
        unidad.iniciarRefrigerio(600, INICIO_TURNO);

        assertEquals(CalendarioTurnos.SIN_LIMITE, CalendarioTurnos.limiteRegreso(unidad, 700));
    }

    @Test
    void limiteRegreso_ventanaYaPasada_noTieneLimite() {
        assertEquals(CalendarioTurnos.SIN_LIMITE, CalendarioTurnos.limiteRegreso(unidad(), ULTIMO_INICIO + 1));
    }

    @Test
    void finDelSiguienteTurno_turnoDeLasSiete_terminaDieciseisHorasDespues() {
        assertEquals(1380, CalendarioTurnos.finDelSiguienteTurno(EN_EL_TURNO));
    }

    @Test
    void proximoTurnoDeLasTres_instanteYaEnEseTurno_devuelveEseMismoInicio() {
        assertEquals(900, CalendarioTurnos.proximoTurnoDeLasTres(900));
    }

    @Test
    void proximoTurnoDeLasTres_instanteAntesDelTurno_devuelveElMismoDia() {
        assertEquals(900, CalendarioTurnos.proximoTurnoDeLasTres(500));
    }

    @Test
    void proximoTurnoDeLasTres_instanteDespuesDelTurno_avanzaAlDiaSiguiente() {
        assertEquals(2340, CalendarioTurnos.proximoTurnoDeLasTres(901));
    }

    private static Vehiculo unidad() {
        return new Vehiculo(1, TipoVehiculo.AUTO, ConfiguracionDominio.crearAlmacenes().get(0));
    }
}
