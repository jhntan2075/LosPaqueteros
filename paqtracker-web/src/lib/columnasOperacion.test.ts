import { describe, expect, it } from 'vitest';
import { ANCHO_PANEL, reservaPanelDerecho, type DisposicionPanelDerecho } from './columnasOperacion';

const reserva = (parcial: Partial<DisposicionPanelDerecho>) =>
  reservaPanelDerecho({ panelAbierto: false, enfoque: false, celular: false, ancho: 1280, ...parcial });

describe('Operación · reserva del panel derecho flotante', () => {
  it('cerrado, reserva la barra de 84 px más su margen de 12 px', () => {
    expect(reserva({})).toBe(ANCHO_PANEL.barra + ANCHO_PANEL.margen);
    expect(reserva({})).toBe(96);
  });

  it('abierto, reserva el panel (hasta 360 px) más su margen de 12 px', () => {
    expect(reserva({ panelAbierto: true, ancho: 1279 })).toBe(372);
    expect(reserva({ panelAbierto: true, ancho: 768 })).toBe(372);
    // En un área angosta el panel mide menos: 400 − 72 = 328 (+ 12 de margen).
    expect(reserva({ panelAbierto: true, ancho: 400 })).toBe(340);
  });

  it('en solo mapa, en celular o sin medidas todavía no reserva ancho derecho', () => {
    expect(reserva({ enfoque: true, panelAbierto: true })).toBe(0);
    expect(reserva({ celular: true, panelAbierto: true })).toBe(0);
    expect(reserva({ ancho: 0 })).toBe(0);
  });
});
