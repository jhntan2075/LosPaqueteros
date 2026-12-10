import { ALMACENES, UNIDADES } from '../../config/dominio';
import { capitalizar, formatearDiaMesHora, formatearHora, formatearTiempoRestante } from '../../lib/formato';
import type { IdAlmacenApi, ParadaPlanificadaApi, PlanEstableApi, RutaPlanificadaApi } from '../../types/api';
import type { Tono } from '../ui';

// Cómo se lee la última planificación estable, en un solo lugar: la pantalla del informe, el CSV y el PDF
// dicen lo mismo con las mismas palabras (heurística 4 de Nielsen: consistencia).

const MS_POR_MINUTO = 60_000;

/** Bajo este margen (min) una entrega va "justa": ámbar, como el semáforo de tiempo restante. */
export const MARGEN_JUSTO_MIN = 120;

export const nombreAlmacen = (id: IdAlmacenApi) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;
export const ubicacionAlmacen = (id: IdAlmacenApi) => ALMACENES.find((a) => a.id === id)?.ubicacion ?? null;
export const nombreUnidad = (ruta: RutaPlanificadaApi) => `${capitalizar(UNIDADES[ruta.tipo].nombre)} ${ruta.unidad}`;
export const fecha = (ms: number) => formatearDiaMesHora(new Date(ms));
export const hora = (ms: number) => formatearHora(new Date(ms));

/** Margen con el que llega la parada (min): positivo antes del plazo, negativo con retraso. */
export const margenMinutos = (p: Pick<ParadaPlanificadaApi, 'llegadaMs' | 'horaLimiteMs'>) => Math.round((p.horaLimiteMs - p.llegadaMs) / MS_POR_MINUTO);

export const tonoMargen = (minutos: number): Tono => (minutos < 0 ? 'critical' : minutos < MARGEN_JUSTO_MIN ? 'warn' : 'ok');

/** "4 h 10 min antes" / "10 min tarde" / "justo a tiempo". */
export const textoMargenPlan = (minutos: number) =>
  minutos === 0 ? 'justo a tiempo' : `${formatearTiempoRestante(minutos)} ${minutos > 0 ? 'antes' : 'tarde'}`;

export const etiquetaMargen = (minutos: number) => (minutos < 0 ? 'con retraso' : minutos < MARGEN_JUSTO_MIN ? 'justo a tiempo' : 'a tiempo');

export const ocupacion = (ruta: RutaPlanificadaApi) => (ruta.capacidad === 0 ? 0 : Math.round((ruta.carga / ruta.capacidad) * 100));

/** La unidad sale con este plan (o ya estaba en camino desde uno anterior). */
export const saleConEstePlan = (ruta: RutaPlanificadaApi, plan: PlanEstableApi) => ruta.salidaMs >= plan.instanteMs;

export const peorMargen = (ruta: RutaPlanificadaApi) => Math.min(...ruta.paradas.map(margenMinutos));

const mismoDia = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * La ruta de una unidad contada como una frase (heurística 2: el lenguaje del usuario). Ej.: "Sale de Central el
 * 20/12 21:30, entrega 3 paquetes en (38, 34) a las 01:18, 4 h 10 min antes del plazo. Regresa a las 02:57, tras
 * 98 km con el 13 % de su capacidad ocupada."
 */
export function fraseRuta(ruta: RutaPlanificadaApi, plan: PlanEstableApi): string {
  const partes = ruta.paradas.map((p, i) => {
    const margen = margenMinutos(p);
    const paquetes = `${p.cantidad} ${p.cantidad === 1 ? 'paquete' : 'paquetes'}`;
    const cuando = margen < 0 ? `${textoMargenPlan(margen)}` : margen === 0 ? 'justo a tiempo' : `${textoMargenPlan(margen)} del plazo`;
    return `${i === 0 ? 'entrega' : 'luego entrega'} ${paquetes} en (${p.destino.x}, ${p.destino.y}) a las ${hora(p.llegadaMs)}, ${cuando}`;
  });
  const regreso = mismoDia(ruta.salidaMs, ruta.regresoMs) ? hora(ruta.regresoMs) : fecha(ruta.regresoMs);
  return (
    `${saleConEstePlan(ruta, plan) ? 'Sale' : 'Salió'} de ${nombreAlmacen(ruta.almacenOrigen)} el ${fecha(ruta.salidaMs)}, ${partes.join('; ')}. ` +
    `Regresa a las ${regreso}, tras ${ruta.distanciaKm} km con el ${ocupacion(ruta)} % de su capacidad ocupada.`
  );
}

export type OrdenPlan = 'salida' | 'margen' | 'carga' | 'km';

export const ORDENES_PLAN: { valor: OrdenPlan; etiqueta: string }[] = [
  { valor: 'salida', etiqueta: 'Hora de salida' },
  { valor: 'margen', etiqueta: 'Margen más ajustado' },
  { valor: 'carga', etiqueta: 'Más cargadas' },
  { valor: 'km', etiqueta: 'Más km' },
];

const COMPARAR: Record<OrdenPlan, (a: RutaPlanificadaApi, b: RutaPlanificadaApi) => number> = {
  salida: (a, b) => a.salidaMs - b.salidaMs || a.unidad.localeCompare(b.unidad),
  margen: (a, b) => peorMargen(a) - peorMargen(b),
  carga: (a, b) => ocupacion(b) - ocupacion(a),
  km: (a, b) => b.distanciaKm - a.distanciaKm,
};

export const ordenarRutas = (rutas: RutaPlanificadaApi[], orden: OrdenPlan) => [...rutas].sort(COMPARAR[orden]);

/** Busca por unidad (A-05) o pedido (P-3006789), sin distinguir mayúsculas. */
export const coincide = (ruta: RutaPlanificadaApi, texto: string) => {
  const q = texto.trim().toLowerCase();
  return !q || [ruta.unidad, nombreUnidad(ruta), ...ruta.paradas.map((p) => p.pedido)].some((t) => t.toLowerCase().includes(q));
};

export interface ResumenPlan {
  paradas: number;
  paquetes: number;
  km: number;
  salenConEstePlan: number;
  tarde: number;
  /** La entrega con menos margen, o null si el plan no tiene paradas. */
  masAjustada: (ParadaPlanificadaApi & { unidad: string; margen: number }) | null;
}

export function resumirPlan(plan: PlanEstableApi): ResumenPlan {
  const todas = plan.rutas.flatMap((r) => r.paradas.map((p) => ({ ...p, unidad: r.unidad, margen: margenMinutos(p) })));
  return {
    paradas: todas.length,
    paquetes: plan.rutas.reduce((t, r) => t + r.carga, 0),
    km: plan.rutas.reduce((t, r) => t + r.distanciaKm, 0),
    salenConEstePlan: plan.rutas.filter((r) => saleConEstePlan(r, plan)).length,
    tarde: todas.filter((p) => p.margen < 0).length,
    masAjustada: todas.reduce<ResumenPlan['masAjustada']>((peor, p) => (!peor || p.margen < peor.margen ? p : peor), null),
  };
}

/** Veredicto del plan en una frase, lo primero que se lee de la pestaña. */
export function veredictoPlan(r: ResumenPlan): { tono: Tono; frase: string } {
  if (r.paradas === 0) return { tono: 'neutral', frase: 'El plan no deja entregas pendientes: todas las unidades terminaron sus rutas.' };
  if (r.tarde > 0) return { tono: 'critical', frase: `${r.tarde} de ${r.paradas} entregas llegarían tarde. Ordena por «Margen más ajustado» para verlas primero.` };
  const m = r.masAjustada!;
  return {
    tono: 'ok',
    frase: `Las ${r.paradas} entregas llegan a tiempo. La más ajustada es ${m.pedido} (${m.unidad}), que llega ${textoMargenPlan(m.margen)}${m.margen > 0 ? ' del plazo' : ''}.`,
  };
}

/** Eje de la línea de tiempo del plan (pantalla y PDF): del primer evento al último, en marcas de 1, 2, 4, 6 o 12 h
 *  según el rango, para que se lean sin amontonarse. */
export function ejeTiempoPlan(plan: PlanEstableApi): { inicio: number; fin: number; marcas: number[] } {
  const HORA = 3_600_000;
  const desde = Math.min(plan.instanteMs, ...plan.rutas.map((r) => r.salidaMs));
  const hasta = Math.max(plan.instanteMs, ...plan.rutas.map((r) => r.regresoMs));
  const h = (hasta - desde) / HORA;
  const paso = (h <= 8 ? 1 : h <= 16 ? 2 : h <= 36 ? 4 : h <= 72 ? 6 : 12) * HORA;
  const inicio = Math.floor(desde / paso) * paso;
  const fin = Math.max(inicio + paso, Math.ceil(hasta / paso) * paso);
  const marcas: number[] = [];
  for (let t = inicio; t <= fin; t += paso) marcas.push(t);
  return { inicio, fin, marcas };
}
