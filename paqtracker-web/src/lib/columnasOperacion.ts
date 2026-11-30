// Reparto del ancho de Operación: [mapa] [panel], como valor de grid-template-columns. Cerrado, el panel es una
// barra de ancho fijo; abierto toma lo que el mapa no usa, entre su mínimo y su máximo. La única columna flexible
// es la del mapa: así no queda ningún hueco junto al borde.

/** Anchos en px: la barra cerrada y los márgenes entre los que se mueve el panel abierto. */
export const ANCHO_PANEL = { barra: 84, min: 320, max: 360 };

/**
 * Ancho que pide el mapa cuando la ciudad llena el alto del área: la ciudad, su marco de 28 px y un carril de
 * 28 px más a cada lado para que los controles no la tapen. El panel cede ancho antes de achicar la ciudad.
 */
const ANCHO_MAPA = 'calc((100cqh - 56px) * 70 / 50 + 112px)';

/**
 * Con el panel flotante, cuánto de la columna del mapa queda debajo de él. El mapa y sus controles se encuadran
 * en lo que sigue libre.
 */
export function solapeDelPanel(ancho: number): number {
  if (ancho <= 0) return 0;
  // El mismo ancho que la clase del panel flotante en ModuloOperacion: min(360px, 100% − 72px).
  const panel = Math.min(ANCHO_PANEL.max, ancho - 72);
  return Math.max(0, panel - ANCHO_PANEL.barra);
}

export interface DisposicionOperacion {
  panelAbierto: boolean;
  /** Con el panel flotante la columna solo guarda el lugar de la barra. */
  flotantes: boolean;
  /** "Solo mapa". */
  enfoque: boolean;
}

export function columnasOperacion({ panelAbierto, flotantes, enfoque }: DisposicionOperacion): string {
  if (enfoque) return 'minmax(0,1fr) 0px';
  const { barra, min, max } = ANCHO_PANEL;
  const ancho = panelAbierto && !flotantes ? `clamp(${min}px, 100cqw - ${ANCHO_MAPA}, ${max}px)` : `${barra}px`;
  return `minmax(0,1fr) ${ancho}`;
}
