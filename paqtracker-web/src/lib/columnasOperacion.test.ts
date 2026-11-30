import { describe, expect, it } from 'vitest';
import { columnasOperacion, solapeDelPanel, type DisposicionOperacion } from './columnasOperacion';

const columnas = (parcial: Partial<DisposicionOperacion>) =>
  columnasOperacion({ panelAbierto: false, flotantes: false, enfoque: false, ...parcial });
const MAPA = 'calc((100cqh - 56px) * 70 / 50 + 56px)';

describe('Operación · cuánto del mapa tapa el panel flotante', () => {
  it('es la parte del recuadro que queda bajo el panel', () => {
    // 1279 × 668: el mapa llena el alto (913 px) y queda centrado en 1195; el panel de 360 empieza en 919.
    expect(solapeDelPanel(1279, 668)).toBe(135);
    // 768 × 972: el mapa ocupa los 684 px libres; el panel empieza en 408.
    expect(solapeDelPanel(768, 972)).toBe(276);
  });

  it('sin medidas todavía, o si el mapa no llega al panel, no hay solape', () => {
    expect(solapeDelPanel(0, 0)).toBe(0);
    expect(solapeDelPanel(2000, 400)).toBe(0);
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
