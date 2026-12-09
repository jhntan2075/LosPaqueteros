import type { RangosSemaforoApi } from '../../types/api';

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
