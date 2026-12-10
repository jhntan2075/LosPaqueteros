package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.dto;

import pe.pucp.paqtracker.modulos.configuracion.aplicacion.dto.RangosSemaforoApi;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.AlmacenCierre;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ColapsoRegistrado;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.PedidoTardio;
import pe.pucp.paqtracker.modulos.ejecucion.dominio.ResultadoEjecucion;
import pe.pucp.paqtracker.modulos.planificacion.aplicacion.dto.ComposicionFlota;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Datos unificados para generar el informe de la simulacion en PDF (tanto en vivo como guardada).
 *
 * @param id                      identificador de la ejecucion
 * @param nombre                  nombre visible
 * @param tipoEscenario           DIA_A_DIA, SIMULACION_PERIODO o COLAPSO_LOGISTICO
 * @param estado                  estado actual
 * @param algoritmo               GA o IACO
 * @param fechaInicio             primer dia del horizonte
 * @param horaInicio              hora del primer dia en la que arranca el reloj
 * @param dias                    dias del horizonte
 * @param factorAceleracion       factor k
 * @param historica               verdadero si viene de la base de datos (ya no esta en memoria)
 * @param flota                   composicion de la flota
 * @param parametros              parametros del reloj y semaforo (en vivo; null en guardada)
 * @param rangosSemaforo          rangos del semaforo usados
 * @param metricas                metricas completas (B1 + B2)
 * @param tiempoComputoPromedioMs tiempo de computo promedio del planificador
 * @param tiempoComputoUltimoMs   tiempo de computo de la ultima planificacion (solo en vivo; null en guardada)
 * @param colapso                 detalle del colapso (B4), o null si no colapso
 * @param almacenes               stock de almacenes al cierre o al instante de consulta (B2)
 * @param pedidosTardios          hasta 10 pedidos con mayor retraso (B3)
 * @param plan                    ultima planificacion estable (solo en vivo; null en guardada o si no planifico)
 * @param origenDatos             SISTEMA o ARCHIVO
 * @param semilla                 semilla del planificador, o null
 * @param relojAlcanzado          instante simulado alcanzado
 * @param creadaEn                instante real de creacion
 * @param finalizadaEn            instante real de termino, o null si sigue en curso
 */
public record InformeEjecucion(String id, String nombre, String tipoEscenario, String estado, String algoritmo,
                               LocalDate fechaInicio, LocalTime horaInicio, int dias, double factorAceleracion,
                               boolean historica, ComposicionFlota flota, ParametrosEjecucion parametros,
                               RangosSemaforoApi rangosSemaforo, ResultadoEjecucion metricas,
                               double tiempoComputoPromedioMs, Long tiempoComputoUltimoMs,
                               ColapsoRegistrado colapso, List<AlmacenCierre> almacenes,
                               List<PedidoTardio> pedidosTardios, PlanEstable plan, String origenDatos,
                               Long semilla, Instant relojAlcanzado, Instant creadaEn, Instant finalizadaEn) {
}
