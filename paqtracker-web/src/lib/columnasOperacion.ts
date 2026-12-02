// Reserva del panel derecho flotante sobre el mapa: tanto la barra cerrada como el panel abierto flotan con
// margen de 12 px respecto al borde derecho. El mapa llena el 100 % del área y encuadra en lo que queda libre.

/** Anchos en px: la barra cerrada, los límites del panel abierto y su margen respecto al borde. */
export const ANCHO_PANEL = { barra: 84, min: 320, max: 360, margen: 12 };

export interface DisposicionPanelDerecho {
  panelAbierto: boolean;
  enfoque: boolean;
  celular: boolean;
  ancho: number;
}

/**
 * Ancho desde el borde derecho ocupado por la barra o el panel flotante (incluido su margen de 12 px).
 * El mapa, sus controles y sus avisos se encuadran en el espacio que queda libre a la izquierda.
 */
export function reservaPanelDerecho({ panelAbierto, enfoque, celular, ancho }: DisposicionPanelDerecho): number {
  if (enfoque || celular || ancho <= 0) return 0;
  if (!panelAbierto) return ANCHO_PANEL.barra + ANCHO_PANEL.margen;
  // Mismo tope que la clase del panel flotante en AreaMapaPanel: min(360px, 100% − 72px).
  const panel = Math.min(ANCHO_PANEL.max, Math.max(0, ancho - 72));
  return panel > 0 ? panel + ANCHO_PANEL.margen : 0;
}
