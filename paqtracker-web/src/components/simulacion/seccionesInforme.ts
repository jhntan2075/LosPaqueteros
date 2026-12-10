import { describirFactor } from '../../config/velocidad';
import { formatearCronometro, formatearDiasHoras, formatearFechaLarga, formatearMiles, formatearPorcentaje } from '../../lib/formato';
import type { EjecucionApi } from '../../types/api';
import type { DatosOperacion } from '../../types/operacion';
import type { EstadoCorrida } from '../../types/simulacion';
import type { Tono } from '../ui';
import { filasRangos, textoHolgura } from './textoRangos';

// Filas del informe de la corrida, en un solo lugar: la pantalla y el PDF muestran exactamente lo mismo.

export interface FilaInforme {
  etiqueta: string;
  valor: string;
  tono?: Tono;
}

export interface SeccionesInforme {
  resultado: FilaInforme[];
  indicadores: FilaInforme[];
  parametros: FilaInforme[];
}

/** Reloj y semáforo con los que corre; una ejecución histórica no los tiene y no muestra estas filas. */
function filasParametros(ejecucion: EjecucionApi): FilaInforme[] {
  const parametros = ejecucion.parametros;
  if (!parametros) return [];
  return [
    { etiqueta: 'Factor de aceleración (k)', valor: describirFactor(parametros.factorAceleracionK) },
    { etiqueta: 'Planifica cada', valor: `${parametros.saltoAlgoritmoSaMinutos} min simulados` },
    { etiqueta: 'Actualiza la vista cada', valor: `${parametros.saltoConsumoScSegundos} s reales` },
    { etiqueta: 'Semáforo de tiempo restante', valor: textoHolgura(parametros.fraccionSemaforoRojo, parametros.fraccionSemaforoAmbar) },
    // Los rangos de carga y stock son propios de la simulación; el de holgura ya sale de sus parámetros.
    ...(ejecucion.rangosSemaforo ? filasRangos(ejecucion.rangosSemaforo, false).map(([etiqueta, valor]) => ({ etiqueta, valor })) : []),
  ];
}

export const textoEscenario = (ejecucion: EjecucionApi) =>
  ejecucion.tipoEscenario === 'COLAPSO_LOGISTICO' ? 'Hasta el colapso' : `Simulación ${ejecucion.dias} días`;

export function construirSeccionesInforme(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion): SeccionesInforme {
  const { resumen, indicadores } = datos;
  const colapso = estado === 'COLAPSO';
  return {
    resultado: [
      { etiqueta: 'Escenario', valor: textoEscenario(ejecucion) },
      {
        etiqueta: colapso ? 'Instante del colapso' : 'Reloj simulado',
        valor: formatearFechaLarga(datos.reloj, false),
        tono: colapso ? 'critical' : undefined,
      },
      { etiqueta: 'Operación soportada', valor: formatearDiasHoras(datos.transcurridoSimuladoMs) },
      { etiqueta: 'Tiempo de ejecución', valor: formatearCronometro(datos.transcurridoRealMs) },
      { etiqueta: 'Planificaciones', valor: formatearMiles(indicadores.replanificaciones) },
      { etiqueta: 'Tiempo de la última planificación', valor: `${indicadores.tiempoComputoUltimoTaMs} ms` },
    ],
    indicadores: [
      { etiqueta: 'Pedidos', valor: formatearMiles(resumen.total) },
      { etiqueta: 'Entregados', valor: formatearMiles(resumen.entregados) },
      { etiqueta: 'Cumplimiento en plazo', valor: formatearPorcentaje(indicadores.porcentajeCumplimiento) },
      { etiqueta: 'Fuera de plazo', valor: String(resumen.fueraDePlazo), tono: resumen.fueraDePlazo > 0 ? 'critical' : undefined },
      { etiqueta: 'En espera al cierre', valor: String(resumen.enEspera) },
      { etiqueta: 'Distancia recorrida', valor: `${formatearMiles(Math.round(indicadores.distanciaTotalKm))} km` },
    ],
    parametros: [
      { etiqueta: 'Inicio', valor: formatearFechaLarga(datos.relojInicio, false) },
      {
        etiqueta: 'Flota',
        valor: `${formatearMiles(ejecucion.flota.autos)} autos · ${formatearMiles(ejecucion.flota.motos)} motos · ${formatearMiles(ejecucion.flota.bicicletas)} bicis`,
      },
      ...filasParametros(ejecucion),
    ],
  };
}

/** Cómo terminó la corrida, en una frase: lo primero que se lee del informe. */
export interface VeredictoInforme {
  tono: Tono;
  frase: string;
}

export function veredictoInforme(ejecucion: EjecucionApi, estado: EstadoCorrida, datos: DatosOperacion): VeredictoInforme {
  const { resumen } = datos;
  const entregas = `entregó ${formatearMiles(resumen.entregados)} de ${formatearMiles(resumen.total)} pedidos`;
  const plazo =
    resumen.fueraDePlazo === 0 ? 'ninguno fuera de plazo' : `${formatearMiles(resumen.fueraDePlazo)} fuera de plazo`;
  const soportada = formatearDiasHoras(datos.transcurridoSimuladoMs);
  switch (estado) {
    case 'COLAPSO':
      return { tono: 'critical', frase: `Colapsó el ${formatearFechaLarga(datos.reloj, false)}, tras ${soportada} de operación: ${entregas}.` };
    case 'COMPLETADA':
      return {
        tono: resumen.fueraDePlazo > 0 ? 'warn' : 'ok',
        frase:
          ejecucion.tipoEscenario === 'COLAPSO_LOGISTICO'
            ? `Terminó sin colapsar tras ${soportada}: ${entregas}, ${plazo}.`
            : `Completó los ${ejecucion.dias} días simulados: ${entregas}, ${plazo}.`,
      };
    case 'DETENIDA':
      return { tono: 'warn', frase: `Se detuvo antes de terminar, tras ${soportada}: ${entregas}, ${plazo}.` };
    default:
      return { tono: 'primary', frase: `Sigue en curso (${soportada} simulados): por ahora ${entregas}, ${plazo}.` };
  }
}

/** "1 dic 2026 · 00:00 → 6 dic 2026 · 00:00 · corrió 02:58 a ×180": el contexto bajo la frase. */
export const contextoInforme = (ejecucion: EjecucionApi, datos: DatosOperacion) => ({
  escenario: textoEscenario(ejecucion),
  periodo: `${formatearFechaLarga(datos.relojInicio, false)} → ${formatearFechaLarga(datos.reloj, false)}`,
  ejecucion: `corrió ${formatearCronometro(datos.transcurridoRealMs)}${ejecucion.parametros ? ` a ×${ejecucion.parametros.factorAceleracionK}` : ''}`,
});

/** Reparto de los pedidos para la barra apilada del informe. */
export const tramosPedidos = (datos: DatosOperacion) => {
  const { resumen } = datos;
  return [
    { nombre: 'entregados a tiempo', cantidad: resumen.enPlazo, tono: 'ok' as Tono },
    { nombre: 'fuera de plazo', cantidad: resumen.fueraDePlazo, tono: 'critical' as Tono },
    { nombre: 'en ruta', cantidad: resumen.enRuta, tono: 'primary' as Tono },
    { nombre: 'en espera', cantidad: resumen.enEspera, tono: 'neutral' as Tono },
  ];
};

/** Las filas de semáforo salen como barras en pantalla (y como texto en el PDF). */
export const esFilaSemaforo = (fila: FilaInforme) => fila.etiqueta.startsWith('Semáforo de');
