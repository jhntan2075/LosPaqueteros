// Reparto del ancho de Operación: [mapa] [panel], como valor de grid-template-columns. Cerrado, el panel es una
// barra de ancho fijo; abierto toma lo que el mapa no usa, entre su mínimo y su máximo. La única columna flexible
// es la del mapa: así no queda ningún hueco junto al borde.

/** Anchos en px: la barra cerrada y los márgenes entre los que se mueve el panel abierto. */
export const ANCHO_PANEL = { barra: 84, min: 320, max: 360 };

/** Ancho del recuadro del mapa cuando llena el alto del área. */
const ANCHO_MAPA = 'calc((100cqh - 56px) * 70 / 50 + 56px)';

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
