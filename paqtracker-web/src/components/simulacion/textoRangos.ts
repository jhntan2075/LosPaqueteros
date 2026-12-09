import type { RangosSemaforoApi } from '../../types/api';
import type { Tono } from '../ui';
import { NOMBRE_CARGA, NOMBRE_HOLGURA, NOMBRE_STOCK } from '../../config/glosario';

// Los rangos de una simulación escritos para el informe y el resultado guardado.

const pct = (fraccion: number) => `${Math.round(fraccion * 1000) / 10} %`;

/** "ajustado < 40 % · crítico < 15 %", como se lee en el informe. */
export const textoHolgura = (rojo: number, ambar: number) => `justo < ${pct(ambar)} · urgente < ${pct(rojo)}`;

/** Las tres filas de rangos de una simulación: holgura, carga de unidades y stock de almacenes. */
export function filasRangos(rangos: RangosSemaforoApi, conHolgura = true): [string, string][] {
  const { ocupacionUnidad: unidad, inventario, ocupacionAlmacen } = rangos;
  const filas: [string, string][] = [
    [
      'Semáforo de carga (unidades)',
      `vacío ≤ ${pct(unidad.vacio)} · ámbar desde ${pct(unidad.ambar)} · rojo desde ${pct(unidad.rojo)}`,
    ],
    [
      'Semáforo de stock (almacenes)',
      `vacío ≤ ${pct(ocupacionAlmacen.vacio)} · rojo < ${pct(inventario.rojo)} · ámbar < ${pct(inventario.ambar)}`,
    ],
  ];
  return conHolgura ? [['Semáforo de tiempo restante', textoHolgura(rangos.holgura.rojo, rangos.holgura.ambar)], ...filas] : filas;
}

/** Tramo de una barra de rangos: fracción de 0 a 1 donde empieza y termina, y su color. */
export interface TramoRango {
  desde: number;
  hasta: number;
  tono: Tono;
  nombre: string;
}

export interface BarraDeRangos {
  etiqueta: string;
  /** El mismo texto del informe: la barra no es la única señal. */
  texto: string;
  tramos: TramoRango[];
}

const tramos = (lista: TramoRango[]) => lista.filter((t) => t.hasta > t.desde);

/** El semáforo de tiempo restante como barra (rojo y ámbar: fracciones del plazo). */
export const barraHolgura = (rojo: number, ambar: number): BarraDeRangos => ({
  etiqueta: 'Tiempo restante',
  texto: textoHolgura(rojo, ambar),
  tramos: tramos([
    { desde: 0, hasta: rojo, tono: 'critical', nombre: NOMBRE_HOLGURA.ROJO },
    { desde: rojo, hasta: ambar, tono: 'warn', nombre: NOMBRE_HOLGURA.AMBAR },
    { desde: ambar, hasta: 1, tono: 'ok', nombre: NOMBRE_HOLGURA.VERDE },
  ]),
});

/** Los tres semáforos de una simulación como barras de 0 a 100 %. */
export function barrasRangos(rangos: RangosSemaforoApi): BarraDeRangos[] {
  const { holgura, ocupacionUnidad: unidad, inventario, ocupacionAlmacen } = rangos;
  const [, carga, stock] = filasRangos(rangos);
  return [
    barraHolgura(holgura.rojo, holgura.ambar),
    {
      etiqueta: 'Carga (unidades)',
      texto: carga[1],
      tramos: tramos([
        { desde: 0, hasta: unidad.vacio, tono: 'neutral', nombre: NOMBRE_CARGA.VACIO },
        { desde: unidad.vacio, hasta: unidad.ambar, tono: 'ok', nombre: NOMBRE_CARGA.VERDE },
        { desde: unidad.ambar, hasta: unidad.rojo, tono: 'warn', nombre: NOMBRE_CARGA.AMBAR },
        { desde: unidad.rojo, hasta: 1, tono: 'critical', nombre: NOMBRE_CARGA.ROJO },
      ]),
    },
    {
      etiqueta: 'Stock (almacenes)',
      texto: stock[1],
      tramos: tramos([
        { desde: 0, hasta: ocupacionAlmacen.vacio, tono: 'neutral', nombre: NOMBRE_STOCK.VACIO },
        { desde: ocupacionAlmacen.vacio, hasta: inventario.rojo, tono: 'critical', nombre: NOMBRE_STOCK.ROJO },
        { desde: inventario.rojo, hasta: inventario.ambar, tono: 'warn', nombre: NOMBRE_STOCK.AMBAR },
        { desde: inventario.ambar, hasta: 1, tono: 'ok', nombre: NOMBRE_STOCK.VERDE },
      ]),
    },
  ];
}
