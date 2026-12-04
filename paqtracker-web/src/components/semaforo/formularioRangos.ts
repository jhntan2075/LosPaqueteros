import { useCallback, useMemo, useState } from 'react';
import { NOMBRE_HOLGURA, NOMBRE_CARGA, NOMBRE_STOCK } from '../../config/glosario';
import { erroresPorGrupo, type GrupoRango } from '../../config/rangosSemaforo';
import type { NivelCarga } from '../../lib/semaforo';
import type { RangosSemaforoApi } from '../../types/api';

// Lógica del formulario de rangos del semáforo, sin dibujo: los grupos que se editan, el paso entre el texto
// escrito (en porcentaje) y los rangos de la API (fracciones), el estado del formulario y las bandas del 0–100 %
// de cada grupo. Lo dibuja EditorRangosSemaforo.

export type Grupo = keyof RangosSemaforoApi;
export type Umbral = 'vacio' | 'ambar' | 'rojo';

/** Un campo de texto por umbral, en porcentaje: "15" es 15 %. */
export type Formulario = Record<Grupo, Partial<Record<Umbral, string>>>;

interface CampoUmbral {
  umbral: Umbral;
  etiqueta: string;
}

interface DefinicionGrupo {
  grupo: GrupoRango;
  mide: string;
  campos: CampoUmbral[];
}

const POR_DEBAJO: CampoUmbral[] = [
  { umbral: 'rojo', etiqueta: 'Rojo por debajo de' },
  { umbral: 'ambar', etiqueta: 'Ámbar por debajo de' },
];

const CARGA: CampoUmbral[] = [
  { umbral: 'vacio', etiqueta: 'Vacío hasta' },
  { umbral: 'ambar', etiqueta: 'Ámbar desde' },
  { umbral: 'rojo', etiqueta: 'Rojo desde' },
];

// El vacío del stock viaja en `ocupacionAlmacen`; sus otros dos cortes son los de `inventario`.
const STOCK: CampoUmbral[] = [{ umbral: 'vacio', etiqueta: 'Vacío hasta' }, ...POR_DEBAJO];

export const GRUPOS: DefinicionGrupo[] = [
  { grupo: 'holgura', mide: 'Holgura restante sobre el plazo del pedido. Sobre el ámbar es verde.', campos: POR_DEBAJO },
  { grupo: 'ocupacionUnidad', mide: 'Carga de la unidad sobre su capacidad. 0 en vacío = solo sin carga.', campos: CARGA },
  { grupo: 'inventario', mide: 'Stock de un intermedio sobre su capacidad: verde desde el ámbar; en rojo salta la alerta de stock bajo.', campos: STOCK },
];

const aTexto = (fraccion: number) => String(Math.round(fraccion * 1000) / 10);
const aFraccion = (texto: string | undefined) =>
  texto === undefined || texto.trim() === '' ? Number.NaN : Number(texto.replace(',', '.')) / 100;

export function aFormulario(rangos: RangosSemaforoApi): Formulario {
  const formulario = {} as Formulario;
  for (const { grupo, campos } of GRUPOS) {
    const cortes = (
      grupo === 'inventario' ? { ...rangos.inventario, vacio: rangos.ocupacionAlmacen.vacio } : rangos[grupo]
    ) as Partial<Record<Umbral, number>>;
    formulario[grupo] = Object.fromEntries(campos.map(({ umbral }) => [umbral, aTexto(cortes[umbral] ?? 0)]));
  }
  return formulario;
}

export function aRangos(formulario: Formulario): RangosSemaforoApi {
  const porDebajo = (grupo: 'holgura' | 'inventario') => ({
    rojo: aFraccion(formulario[grupo].rojo),
    ambar: aFraccion(formulario[grupo].ambar),
  });
  const inventario = porDebajo('inventario');
  return {
    holgura: porDebajo('holgura'),
    inventario,
    ocupacionUnidad: {
      vacio: aFraccion(formulario.ocupacionUnidad.vacio),
      ambar: aFraccion(formulario.ocupacionUnidad.ambar),
      rojo: aFraccion(formulario.ocupacionUnidad.rojo),
    },
    // La API exige vacío < ámbar < rojo en este grupo y solo se usa su vacío: así su regla coincide con la
    // del stock (vacío < rojo < ámbar).
    ocupacionAlmacen: { vacio: aFraccion(formulario.inventario.vacio), ambar: inventario.rojo, rojo: inventario.ambar },
  };
}

/**
 * Lo que el operador puede cambiar de unos rangos. Del stock de almacenes solo cuenta el vacío: sus otros dos
 * cortes son los de `inventario`, y los de `ocupacionAlmacen` solo cumplen el orden que exige la API.
 */
const editables = (r: RangosSemaforoApi) => [r.holgura, r.inventario, r.ocupacionUnidad, r.ocupacionAlmacen.vacio];

/** Dos rangos son iguales si el operador no ve diferencia entre ellos (para saber si cambió algo). */
export const mismosRangos = (a: RangosSemaforoApi, b: RangosSemaforoApi): boolean =>
  JSON.stringify(editables(a)) === JSON.stringify(editables(b));

/** Estado del formulario de rangos: textos escritos, rangos que representan y errores por grupo. */
export function useFormularioRangos(inicial: RangosSemaforoApi) {
  const [formulario, setFormulario] = useState<Formulario>(() => aFormulario(inicial));
  const rangos = useMemo(() => aRangos(formulario), [formulario]);
  const errores = useMemo(() => erroresPorGrupo(rangos), [rangos]);
  const hayErrores = GRUPOS.some(({ grupo }) => errores[grupo].length > 0);
  const cambiar = useCallback(
    (grupo: Grupo, umbral: Umbral, valor: string) => setFormulario((actual) => ({ ...actual, [grupo]: { ...actual[grupo], [umbral]: valor } })),
    [],
  );
  const reemplazar = useCallback((nuevos: RangosSemaforoApi) => setFormulario(aFormulario(nuevos)), []);
  return { formulario, rangos, errores, hayErrores, cambiar, reemplazar };
}

// ── Vista previa en bandas ────────────────────────────────────────────────────────────────────────────

interface Banda {
  nivel: NivelCarga;
  nombre: string;
  /** Fracciones 0–1 del tramo; un tramo vacío no se dibuja. */
  desde: number;
  hasta: number;
  texto: string;
}

const pct = (fraccion: number) => `${Math.round(fraccion * 1000) / 10} %`;

/** Bandas del 0–100 % de un grupo, o null si sus umbrales no se pueden dibujar (faltan o están fuera de orden). */
export function bandasDe(grupo: GrupoRango, rangos: RangosSemaforoApi): Banda[] | null {
  const hasta = (cortes: number[]) => cortes.every((c) => Number.isFinite(c) && c >= 0 && c <= 1);
  if (grupo === 'holgura') {
    const { rojo, ambar } = rangos.holgura;
    if (!hasta([rojo, ambar]) || rojo >= ambar) return null;
    return [
      { nivel: 'ROJO', nombre: NOMBRE_HOLGURA.ROJO, desde: 0, hasta: rojo, texto: `< ${pct(rojo)}` },
      { nivel: 'AMBAR', nombre: NOMBRE_HOLGURA.AMBAR, desde: rojo, hasta: ambar, texto: `${pct(rojo)}–${pct(ambar)}` },
      { nivel: 'VERDE', nombre: NOMBRE_HOLGURA.VERDE, desde: ambar, hasta: 1, texto: `> ${pct(ambar)}` },
    ];
  }
  if (grupo === 'ocupacionUnidad') {
    const { vacio, ambar, rojo } = rangos.ocupacionUnidad;
    if (!hasta([vacio, ambar, rojo]) || vacio >= ambar || ambar >= rojo) return null;
    return [
      { nivel: 'VACIO', nombre: NOMBRE_CARGA.VACIO, desde: 0, hasta: vacio, texto: vacio === 0 ? '0' : `≤ ${pct(vacio)}` },
      { nivel: 'VERDE', nombre: NOMBRE_CARGA.VERDE, desde: vacio, hasta: ambar, texto: vacio === 0 ? `< ${pct(ambar)}` : `${pct(vacio)}–${pct(ambar)}` },
      { nivel: 'AMBAR', nombre: NOMBRE_CARGA.AMBAR, desde: ambar, hasta: rojo, texto: `${pct(ambar)}–${pct(rojo)}` },
      { nivel: 'ROJO', nombre: NOMBRE_CARGA.ROJO, desde: rojo, hasta: 1, texto: `≥ ${pct(rojo)}` },
    ];
  }
  const { rojo, ambar } = rangos.inventario;
  const vacio = rangos.ocupacionAlmacen.vacio;
  if (!hasta([vacio, rojo, ambar]) || vacio >= rojo || rojo >= ambar) return null;
  return [
    { nivel: 'VACIO', nombre: NOMBRE_STOCK.VACIO, desde: 0, hasta: vacio, texto: vacio === 0 ? '0' : `≤ ${pct(vacio)}` },
    { nivel: 'ROJO', nombre: NOMBRE_STOCK.ROJO, desde: vacio, hasta: rojo, texto: vacio === 0 ? `< ${pct(rojo)}` : `${pct(vacio)}–${pct(rojo)}` },
    { nivel: 'AMBAR', nombre: NOMBRE_STOCK.AMBAR, desde: rojo, hasta: ambar, texto: `${pct(rojo)}–${pct(ambar)}` },
    { nivel: 'VERDE', nombre: NOMBRE_STOCK.VERDE, desde: ambar, hasta: 1, texto: `≥ ${pct(ambar)}` },
  ];
}
