import { describe, expect, it } from 'vitest';
import { columnasOperacion, type DisposicionOperacion } from './columnasOperacion';

const columnas = (parcial: Partial<DisposicionOperacion>) =>
  columnasOperacion({ panelAbierto: false, flotantes: false, enfoque: false, ...parcial });
const MAPA = 'calc((100cqh - 56px) * 70 / 50 + 56px)';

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
