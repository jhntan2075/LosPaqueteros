import { describe, expect, it } from 'vitest';
import { leerPuntos } from './bloqueos';

describe('leerPuntos', () => {
  it('lee una polilínea de tramos horizontales y verticales', () => {
    expect(leerPuntos('23,17, 28,17,28,20')).toEqual({
      puntos: [
        { x: 23, y: 17 },
        { x: 28, y: 17 },
        { x: 28, y: 20 },
      ],
      error: null,
    });
  });

  it('rechaza un tramo diagonal', () => {
    expect(leerPuntos('1,1,5,5').error).toMatch(/diagonal/);
  });

  it('rechaza un vértice fuera de la malla', () => {
    expect(leerPuntos('10,10,10,51').error).toMatch(/fuera de la malla/);
  });

  it('rechaza una coordenada suelta o un solo vértice', () => {
    expect(leerPuntos('1,2,3').error).toMatch(/Falta una coordenada/);
    expect(leerPuntos('1,2').error).toMatch(/al menos dos/);
  });

  it('rechaza texto que no son números', () => {
    expect(leerPuntos('a,b,c,d').error).toMatch(/números enteros/);
    expect(leerPuntos('').error).not.toBeNull();
  });
});
