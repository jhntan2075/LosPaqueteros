import type { CortesCargaApi, CortesPorDebajoApi, RangosSemaforoApi } from '../types/api';

// Rangos vigentes de los semáforos. Hay dos fuentes: los GLOBALES, que el operador cambia desde Configuración y
// que rigen el día a día y las simulaciones nuevas, y los PROPIOS de una simulación, que se eligen al crearla y
// no cambian después. Mientras se ve una simulación, los suyos tapan a los globales; al salir, vuelven los
// globales. El mapa, los paneles, la leyenda y el glosario leen `obtenerRangos` al pintar, y al cambiar
// cualquiera de las dos fuentes se avisa a los suscriptores (useRangosSemaforo) para volver a dibujar.

/** Valores que regían antes de ser configurables; se usan hasta que responde la API. */
export const RANGOS_POR_DEFECTO: RangosSemaforoApi = {
  holgura: { rojo: 0.15, ambar: 0.4 },
  inventario: { rojo: 0.2, ambar: 0.5 },
  ocupacionUnidad: { vacio: 0, ambar: 0.7, rojo: 0.9 },
  ocupacionAlmacen: { vacio: 0, ambar: 0.5, rojo: 0.8 },
};

/** Nombre visible de cada semáforo, en el mismo orden que en el diálogo. */
export const NOMBRE_RANGO: Record<keyof RangosSemaforoApi, string> = {
  holgura: 'Tiempo restante del pedido',
  inventario: 'Stock de almacenes',
  ocupacionUnidad: 'Carga de unidades',
  ocupacionAlmacen: 'Stock de almacenes',
};

let globales: RangosSemaforoApi = RANGOS_POR_DEFECTO;
let propios: RangosSemaforoApi | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((oyente) => oyente());

/** Rangos con los que se pinta ahora: los de la simulación abierta, si la hay, y si no los globales. */
export const obtenerRangos = (): RangosSemaforoApi => propios ?? globales;

/** Rangos globales, aunque haya una simulación abierta: los que se editan en Configuración. */
export const obtenerRangosGlobales = (): RangosSemaforoApi => globales;

/** Verdadero mientras se ve una simulación con sus propios rangos (los globales no la afectan). */
export const hayRangosPropios = (): boolean => propios !== null;

export function fijarRangos(rangos: RangosSemaforoApi): void {
  globales = rangos;
  avisar();
}

/** Pone los rangos de la simulación que se ve; `null` los quita y vuelven los globales. */
export function fijarRangosPropios(rangos: RangosSemaforoApi | null): void {
  if (propios === rangos) return;
  propios = rangos;
  avisar();
}

export function suscribirRangos(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

const porcentaje = (fraccion: number) => `${Math.round(fraccion * 1000) / 10} %`;
const esFraccion = (valor: number) => Number.isFinite(valor) && valor >= 0 && valor <= 1;

function erroresPorDebajo(nombre: string, cortes: CortesPorDebajoApi): string[] {
  if (!esFraccion(cortes.rojo) || !esFraccion(cortes.ambar)) return [`${nombre}: cada umbral debe estar entre 0 % y 100 %.`];
  if (cortes.rojo >= cortes.ambar) {
    return [`${nombre}: el rojo (${porcentaje(cortes.rojo)}) debe ser menor que el ámbar (${porcentaje(cortes.ambar)}).`];
  }
  return [];
}

function erroresCarga(nombre: string, cortes: CortesCargaApi): string[] {
  if (![cortes.vacio, cortes.ambar, cortes.rojo].every(esFraccion)) return [`${nombre}: cada umbral debe estar entre 0 % y 100 %.`];
  if (cortes.vacio >= cortes.ambar || cortes.ambar >= cortes.rojo) {
    return [`${nombre}: debe cumplirse vacío < ámbar < rojo.`];
  }
  return [];
}

/** Stock de almacén: vacío < rojo < ámbar (verde desde ahí). */
function erroresStock({ inventario, ocupacionAlmacen: { vacio } }: RangosSemaforoApi): string[] {
  const errores = erroresPorDebajo(NOMBRE_RANGO.inventario, inventario);
  if (!esFraccion(vacio)) return [...errores, `${NOMBRE_RANGO.inventario}: cada umbral debe estar entre 0 % y 100 %.`];
  if (errores.length === 0 && vacio >= inventario.rojo) {
    return [`${NOMBRE_RANGO.inventario}: el vacío (${porcentaje(vacio)}) debe ser menor que el rojo (${porcentaje(inventario.rojo)}).`];
  }
  return errores;
}

/** Grupos que el operador edita: el stock de almacenes junta `inventario` y el vacío de `ocupacionAlmacen`. */
export type GrupoRango = 'holgura' | 'inventario' | 'ocupacionUnidad';

/** Los errores de cada grupo por separado, para marcarlos junto a sus campos. */
export function erroresPorGrupo(rangos: RangosSemaforoApi): Record<GrupoRango, string[]> {
  return {
    holgura: erroresPorDebajo(NOMBRE_RANGO.holgura, rangos.holgura),
    inventario: erroresStock(rangos),
    ocupacionUnidad: erroresCarga(NOMBRE_RANGO.ocupacionUnidad, rangos.ocupacionUnidad),
  };
}

/** Las mismas reglas que valida la API, para avisar antes de enviar. Vacío si los rangos son coherentes. */
export function validarRangos(rangos: RangosSemaforoApi): string[] {
  const errores = erroresPorGrupo(rangos);
  return [...errores.holgura, ...errores.inventario, ...errores.ocupacionUnidad];
}
