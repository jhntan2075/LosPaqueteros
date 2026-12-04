package pe.pucp.paqtracker.util;

import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Vehiculo;

/**
 * Aritmetica de turnos y refrigerio (LE-023/LE-024). Los turnos duran 8 horas y empiezan a las 07:00,
 * 15:00 y 23:00. En el cambio de turno el conductor alcanza a la unidad donde este, con tiempo de relevo
 * despreciable, asi que una ruta puede cruzarlo.
 *
 * El refrigerio dura una hora por turno y se toma en un almacen, nunca durante una ruta: la unidad come
 * cuando queda libre dentro de su ventana, que va de {@link ConfiguracionDominio#MARGEN_REFRIGERIO_TURNO_MINUTOS}
 * despues del inicio del turno a ese mismo margen antes de su fin. Para que no se quede sin comer, una unidad
 * que aun no comio no sale a una ruta que la devuelva despues del ultimo inicio posible.
 */
public final class CalendarioTurnos {

    /** Sin limite de regreso: la unidad ya comio en el turno o su ventana ya paso. */
    public static final int SIN_LIMITE = Integer.MAX_VALUE;

    private static final int MINUTOS_POR_DIA = 1440;

    /**
     * Minuto absoluto en que inicia el turno vigente en el instante dado.
     *
     * @param instante minuto absoluto a consultar
     * @return minuto absoluto de inicio del turno vigente
     */
    public static int turnoInicio(int instante) {
        int minutoDelDia = Math.floorMod(instante, MINUTOS_POR_DIA);
        int base = instante - minutoDelDia;
        int mejor = Integer.MIN_VALUE;
        for (int inicio : ConfiguracionDominio.iniciosTurno()) {
            if (inicio <= minutoDelDia && inicio > mejor) {
                mejor = inicio;
            }
        }
        if (mejor == Integer.MIN_VALUE) {
            // Antes del primer turno del dia: sigue el turno nocturno del dia anterior.
            int[] inicios = ConfiguracionDominio.iniciosTurno();
            return base - MINUTOS_POR_DIA + inicios[inicios.length - 1];
        }
        return base + mejor;
    }

    /**
     * Minuto absoluto en que termina el turno vigente en el instante dado.
     *
     * @param instante minuto absoluto a consultar
     * @return minuto absoluto de fin del turno vigente
     */
    public static int turnoFin(int instante) {
        return turnoInicio(instante) + ConfiguracionDominio.DURACION_TURNO_MINUTOS;
    }

    /**
     * Minuto absoluto en que termina el turno siguiente al vigente en el
     * instante dado (LE-incidencias, averia tipo 2).
     *
     * @param instante minuto absoluto a consultar
     * @return minuto absoluto de fin del turno siguiente
     */
    public static int finDelSiguienteTurno(int instante) {
        return turnoFin(instante) + ConfiguracionDominio.DURACION_TURNO_MINUTOS;
    }

    /**
     * Minuto absoluto de inicio del primer turno de 15:00 que ocurre en o
     * despues del instante dado (LE-incidencias, averia tipo 3).
     *
     * @param minimoInstante minuto absoluto a partir del cual buscar
     * @return minuto absoluto de inicio de ese turno
     */
    public static int proximoTurnoDeLasTres(int minimoInstante) {
        int inicioTurnoDeLasTres = ConfiguracionDominio.iniciosTurno()[1];
        int minutoDelDia = minimoInstante % MINUTOS_POR_DIA;
        int base = minimoInstante - minutoDelDia;
        if (minutoDelDia <= inicioTurnoDeLasTres) {
            return base + inicioTurnoDeLasTres;
        }
        return base + MINUTOS_POR_DIA + inicioTurnoDeLasTres;
    }

    /**
     * @param instante minuto absoluto a consultar
     * @return primer minuto en que puede empezar el refrigerio del turno vigente
     */
    public static int primerInicioRefrigerio(int instante) {
        return turnoInicio(instante) + ConfiguracionDominio.MARGEN_REFRIGERIO_TURNO_MINUTOS;
    }

    /**
     * @param instante minuto absoluto a consultar
     * @return ultimo minuto en que puede empezar el refrigerio del turno vigente
     */
    public static int ultimoInicioRefrigerio(int instante) {
        return turnoFin(instante) - ConfiguracionDominio.MARGEN_REFRIGERIO_TURNO_MINUTOS;
    }

    /**
     * Indica si una unidad libre en un almacen debe tomar su refrigerio ahora: no ha comido en el turno
     * vigente y el instante cae dentro de su ventana.
     *
     * @param vehiculo unidad libre en un almacen
     * @param instante minuto absoluto actual
     * @return verdadero si le toca comer
     */
    public static boolean puedeTomarRefrigerio(Vehiculo vehiculo, int instante) {
        return !vehiculo.tomoRefrigerioEnTurno(turnoInicio(instante))
                && primerInicioRefrigerio(instante) <= instante && instante <= ultimoInicioRefrigerio(instante);
    }

    /**
     * Hora a la que una unidad que sale ahora debe estar de vuelta en un almacen para alcanzar a comer en
     * su turno: el ultimo inicio posible del refrigerio. Sin limite si ya comio o si su ventana ya paso
     * (entonces ese refrigerio se perdio y no hay nada que proteger).
     *
     * @param vehiculo unidad que sale
     * @param salida   minuto absoluto de salida
     * @return minuto absoluto limite de regreso, o {@link #SIN_LIMITE}
     */
    public static int limiteRegreso(Vehiculo vehiculo, int salida) {
        int ultimoInicio = ultimoInicioRefrigerio(salida);
        if (vehiculo.tomoRefrigerioEnTurno(turnoInicio(salida)) || salida > ultimoInicio) {
            return SIN_LIMITE;
        }
        return ultimoInicio;
    }

    private CalendarioTurnos() {
    }
}
