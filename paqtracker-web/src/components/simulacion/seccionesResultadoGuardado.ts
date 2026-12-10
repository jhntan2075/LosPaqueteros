import { formatearDuracion, formatearFechaCorta, formatearFechaLarga, formatearMiles, formatearPorcentaje } from '../../lib/formato';
import type { EjecucionApi, EstadoEjecucionApi, ResultadoGuardadoApi } from '../../types/api';
import type { Tono } from '../ui';
import type { FilaInforme } from './seccionesInforme';
import { filasRangos } from './textoRangos';

// Resultado guardado de una corrida, armado en un solo lugar: el tablero y su PDF muestran exactamente lo mismo.

export const ESTADO_GUARDADO: Record<EstadoEjecucionApi, { texto: string; tono: Tono }> = {
  CONFIGURADA: { texto: 'Configurada', tono: 'neutral' },
  EN_CURSO: { texto: 'Interrumpida', tono: 'warn' },
  PAUSADA: { texto: 'Interrumpida', tono: 'warn' },
  FINALIZADA: { texto: 'Finalizada', tono: 'ok' },
  COLAPSADA: { texto: 'Colapsada', tono: 'critical' },
};

export const CAUSA_COLAPSO: Record<NonNullable<ResultadoGuardadoApi['colapso']>['causa'], string> = {
  ENTREGA_TARDIA: 'Entrega fuera de plazo',
  PLAZO_VENCIDO_SIN_DESPACHO: 'Plazo vencido sin despacho',
};

const ORIGEN_DATOS: Record<ResultadoGuardadoApi['origenDatos'], string> = {
  SISTEMA: 'Pedidos del sistema',
  ARCHIVO: 'Archivo subido para esta corrida',
};

/** Una de las cifras grandes del tablero. */
export interface CifraResultado {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: Tono;
}

/** Rutas que hizo cada tipo de unidad y cuántas tenía la flota. */
export interface UsoPorTipo {
  tipo: string;
  rutas: number;
  unidades: number;
}

export interface SeccionesResultadoGuardado {
  escenario: string;
  /** "3 mar 2026 → 5 mar 2026"; null si no hay fecha de inicio. */
  periodo: string | null;
  /** "Duró 40 min" (tiempo real); null si la corrida no terminó de guardarse. */
  duracion: string | null;
  cifras: CifraResultado[];
  entregas: FilaInforme[];
  planificador: FilaInforme[];
  usoPorTipo: UsoPorTipo[];
  parametros: FilaInforme[];
  /** Filas del colapso, vacías si no lo hubo. */
  colapso: FilaInforme[];
}

const fecha = (iso: string | null) => (iso ? formatearFechaLarga(new Date(iso), false) : '—');
const milisegundos = (ms: number) => `${formatearMiles(Math.round(ms))} ms`;

/** Inicio de la corrida en hora local, como lo eligió quien la creó. */
const inicioDe = (ejecucion: EjecucionApi): Date | null => {
  if (!ejecucion.fechaInicio) return null;
  const inicio = new Date(`${ejecucion.fechaInicio}T${(ejecucion.horaInicio || '00:00').slice(0, 5)}:00`);
  return Number.isNaN(inicio.getTime()) ? null : inicio;
};

export const textoEscenarioGuardado = (ejecucion: EjecucionApi) =>
  ejecucion.tipoEscenario === 'COLAPSO_LOGISTICO' ? 'Hasta el colapso' : `Simulación ${ejecucion.dias} días`;

export function construirResultadoGuardado(ejecucion: EjecucionApi, resultado: ResultadoGuardadoApi): SeccionesResultadoGuardado {
  const m = resultado.metricas;
  const inicio = inicioDe(ejecucion);
  const alcanzado = resultado.relojAlcanzado ? new Date(resultado.relojAlcanzado) : null;
  const periodo = inicio ? `${formatearFechaCorta(inicio)} → ${alcanzado ? formatearFechaCorta(alcanzado) : 'sin terminar'}` : null;
  const duracionMs = resultado.finalizadaEn ? new Date(resultado.finalizadaEn).getTime() - new Date(resultado.creadaEn).getTime() : null;
  const cumplimiento = m.entregas > 0 ? ((m.entregas - m.incumplimientos) / m.entregas) * 100 : null;
  const colapso = resultado.colapso;

  return {
    escenario: textoEscenarioGuardado(ejecucion),
    periodo,
    duracion: duracionMs !== null && duracionMs >= 0 ? `Duró ${formatearDuracion(duracionMs / 60_000)}` : null,
    cifras: [
      {
        etiqueta: 'Cumplimiento en plazo',
        valor: cumplimiento === null ? '—' : formatearPorcentaje(cumplimiento),
        detalle: `${formatearMiles(m.incumplimientos)} fuera de plazo`,
        tono: cumplimiento === null ? undefined : m.incumplimientos > 0 ? 'warn' : 'ok',
      },
      { etiqueta: 'Entregas', valor: formatearMiles(m.entregas), detalle: `${formatearMiles(m.productosEntregados)} paquetes` },
      { etiqueta: 'Distancia recorrida', valor: `${formatearMiles(Math.round(m.distanciaKm))} km`, detalle: `pico de ${m.picoUnidades} unidades en ruta` },
      {
        etiqueta: 'Tiempo de cómputo',
        valor: milisegundos(resultado.tiempoComputoPromedioMs),
        detalle: `promedio · máximo ${milisegundos(m.tiempoComputoMaxMs)}`,
      },
    ],
    entregas: [
      { etiqueta: 'Entregas tarde', valor: formatearMiles(m.entregasTarde), tono: m.entregasTarde > 0 ? 'critical' : undefined },
      { etiqueta: 'Paquetes fuera de plazo', valor: formatearMiles(m.productosFueraPlazo), tono: m.productosFueraPlazo > 0 ? 'critical' : undefined },
      { etiqueta: 'Retraso acumulado', valor: `${formatearMiles(Math.round(m.retrasoTotalMin))} min` },
      { etiqueta: 'Costo de operación', valor: formatearMiles(Math.round(m.costoTotal)) },
    ],
    planificador: [
      { etiqueta: 'Planificaciones', valor: formatearMiles(m.replanificaciones) },
      { etiqueta: 'Averías atendidas', valor: String(m.averiasAtendidas) },
    ],
    usoPorTipo: [
      { tipo: 'Autos', rutas: m.usoAutos, unidades: ejecucion.flota.autos },
      { tipo: 'Motos', rutas: m.usoMotos, unidades: ejecucion.flota.motos },
      { tipo: 'Bicicletas', rutas: m.usoBicicletas, unidades: ejecucion.flota.bicicletas },
    ],
    parametros: [
      { etiqueta: 'Flota', valor: `${ejecucion.flota.autos} A · ${ejecucion.flota.motos} M · ${ejecucion.flota.bicicletas} B` },
      { etiqueta: 'Pedidos', valor: ORIGEN_DATOS[resultado.origenDatos] },
      { etiqueta: 'Creada', valor: fecha(resultado.creadaEn) },
      { etiqueta: 'Terminó', valor: fecha(resultado.finalizadaEn) },
    ],
    colapso: colapso
      ? [
          { etiqueta: 'Instante', valor: fecha(colapso.fecha), tono: 'critical' },
          { etiqueta: 'Causa', valor: CAUSA_COLAPSO[colapso.causa] },
          { etiqueta: 'Pedido', valor: colapso.pedido },
          { etiqueta: 'Unidad', valor: colapso.unidad ?? 'Sin despachar' },
          { etiqueta: 'Entregar antes de', valor: fecha(colapso.horaLimite) },
          { etiqueta: 'Llegada estimada', valor: fecha(colapso.llegadaEstimada) },
        ]
      : [],
  };
}

/** Lo mismo, como filas del PDF: el informe de una corrida guardada tiene la estructura del informe en vivo. */
export function datosPdfResultadoGuardado(ejecucion: EjecucionApi, secciones: SeccionesResultadoGuardado) {
  const estado = ESTADO_GUARDADO[ejecucion.estado];
  const aPdf = (filas: FilaInforme[]) => filas.map((f) => ({ etiqueta: f.etiqueta, valor: f.valor, critico: f.tono === 'critical' }));
  const rangos = ejecucion.rangosSemaforo ? filasRangos(ejecucion.rangosSemaforo).map(([etiqueta, valor]) => ({ etiqueta, valor })) : [];
  return {
    ejecucionId: ejecucion.id,
    escenario: secciones.escenario,
    estado: estado.texto,
    kpis: secciones.cifras.map((c) => ({ etiqueta: c.etiqueta, valor: c.valor })),
    resultado: aPdf([
      ...(secciones.periodo ? [{ etiqueta: 'Periodo simulado', valor: secciones.periodo }] : []),
      ...(secciones.duracion ? [{ etiqueta: 'Tiempo real', valor: secciones.duracion.replace(/^Duró /, '') }] : []),
      ...secciones.cifras.map((c) => ({ etiqueta: c.etiqueta, valor: c.detalle ? `${c.valor} (${c.detalle})` : c.valor })),
      ...secciones.colapso.map((f) => ({ ...f, etiqueta: `Colapso · ${f.etiqueta}` })),
    ]),
    indicadores: aPdf([
      ...secciones.entregas,
      ...secciones.planificador,
      ...secciones.usoPorTipo.map((u) => ({ etiqueta: `Rutas de ${u.tipo.toLowerCase()}`, valor: `${formatearMiles(u.rutas)} (${u.unidades} unidades)` })),
    ]),
    parametros: aPdf([...secciones.parametros, ...rangos]),
    colapso: ejecucion.estado === 'COLAPSADA',
    sinPlan: 'Corrida guardada: la base conserva su resultado, no sus planes (la última planificación estable solo se guarda mientras la corrida está en memoria).',
  };
}

/** Cómo terminó la corrida guardada, en una frase (lo primero que se lee, como en el informe en vivo). */
export function veredictoGuardado(ejecucion: EjecucionApi, resultado: ResultadoGuardadoApi): { tono: Tono; frase: string } {
  const m = resultado.metricas;
  const entregas = `entregó ${formatearMiles(m.entregas)} pedidos (${formatearMiles(m.productosEntregados)} paquetes)`;
  const plazo = m.incumplimientos === 0 ? 'ninguno fuera de plazo' : `${formatearMiles(m.incumplimientos)} fuera de plazo`;
  switch (ejecucion.estado) {
    case 'COLAPSADA':
      return {
        tono: 'critical',
        frase: resultado.colapso
          ? `Colapsó el ${fecha(resultado.colapso.fecha)}: ${entregas} antes del colapso.`
          : `Colapsó: ${entregas} antes del colapso.`,
      };
    case 'FINALIZADA':
      return {
        tono: m.incumplimientos > 0 ? 'warn' : 'ok',
        frase:
          ejecucion.tipoEscenario === 'COLAPSO_LOGISTICO'
            ? `Terminó sin colapsar: ${entregas}, ${plazo}.`
            : `Completó los ${ejecucion.dias} días simulados: ${entregas}, ${plazo}.`,
      };
    case 'CONFIGURADA':
      return { tono: 'neutral', frase: 'No llegó a iniciarse.' };
    default:
      return { tono: 'warn', frase: `Se interrumpió antes de terminar (la API se reinició): ${entregas}, ${plazo}.` };
  }
}
