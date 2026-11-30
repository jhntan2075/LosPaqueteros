import { describe, expect, it } from 'vitest';
import { columnasOperacion, solapeDelPanel, type DisposicionOperacion } from './columnasOperacion';

const columnas = (parcial: Partial<DisposicionOperacion>) =>
  columnasOperacion({ panelAbierto: false, flotantes: false, enfoque: false, ...parcial });
// La ciudad a todo el alto, con su marco (28 px) y un carril de 28 px más a cada lado para los controles.
const MAPA = 'calc((100cqh - 56px) * 70 / 50 + 112px)';

describe('Operación · cuánto del mapa tapa el panel flotante', () => {
  it('es lo que el panel sobresale de la barra: el mapa llena su columna', () => {
    // El panel de 360 px menos los 84 que la columna ya le reserva.
    expect(solapeDelPanel(1279)).toBe(276);
    expect(solapeDelPanel(768)).toBe(276);
    // En un área angosta el panel mide menos: 400 − 72 = 328.
    expect(solapeDelPanel(400)).toBe(244);
  });

  it('sin medidas todavía no hay solape', () => {
    expect(solapeDelPanel(0)).toBe(0);
  });
});

describe('Operación · reparto del ancho: [mapa] [panel]', () => {
  it('cerrado, la barra mide 84 px y el resto es del mapa', () => {
    expect(columnas({})).toBe('minmax(0,1fr) 84px');
  });

  it('abierto, el panel toma lo que el mapa no usa, entre 320 y 360 px', () => {
    expect(columnas({ panelAbierto: true })).toBe(`minmax(0,1fr) clamp(320px, 100cqw - ${MAPA}, 360px)`);
  });

  it('con el panel flotante solo se reserva la barra', () => {
    expect(columnas({ flotantes: true, panelAbierto: true })).toBe('minmax(0,1fr) 84px');
  });

  it('en solo mapa no se reserva nada', () => {
    expect(columnas({ enfoque: true, panelAbierto: true })).toBe('minmax(0,1fr) 0px');
  });

  it('la única columna flexible es la del mapa', () => {
    for (const panelAbierto of [false, true]) expect(columnas({ panelAbierto }).match(/fr/g)).toHaveLength(1);
  });
});
