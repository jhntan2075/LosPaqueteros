import { describe, expect, it } from 'vitest';
import { escalaMinimaPermitida, limitarVista, pasoCuadricula, puntoEnRecorrido, tramoOrtogonal, type Lienzo } from './malla';

describe('malla', () => {
  it('tramoOrtogonal avanza primero en x y luego en y', () => {
    expect(tramoOrtogonal({ x: 1, y: 1 }, { x: 4, y: 5 })).toEqual([{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 5 }]);
  });

  it('puntoEnRecorrido interpola por longitud y cruza esquinas', () => {
    const camino = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(puntoEnRecorrido(camino, 0)).toEqual({ punto: { x: 0, y: 0 }, tramo: 0 });
    expect(puntoEnRecorrido(camino, 0.25)).toEqual({ punto: { x: 5, y: 0 }, tramo: 0 });
    expect(puntoEnRecorrido(camino, 0.75)).toEqual({ punto: { x: 10, y: 5 }, tramo: 1 });
    expect(puntoEnRecorrido(camino, 1).punto).toEqual({ x: 10, y: 10 });
  });

  it('puntoEnRecorrido acota la fracción a [0, 1]', () => {
    const camino = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    expect(puntoEnRecorrido(camino, -3).punto).toEqual({ x: 0, y: 0 });
    expect(puntoEnRecorrido(camino, 9).punto).toEqual({ x: 10, y: 0 });
  });

  it('pasoCuadricula se afina al acercar', () => {
    expect(pasoCuadricula(1)).toBe(10);
    expect(pasoCuadricula(3)).toBe(5);
    expect(pasoCuadricula(8)).toBe(1);
  });
});

describe('lienzo acotado a la malla', () => {
  const lienzo: Lienzo = { ancho: 1400, alto: 1000, margen: 28, acotada: true };
  it('no se aleja más que la vista completa', () => {
    expect(escalaMinimaPermitida(lienzo)).toBeCloseTo((1000 - 56) / 50);
    const v = limitarVista({ escala: 5, x: 900, y: 900 }, lienzo);
    expect(v.escala).toBeCloseTo(18.88);
    expect(v.y).toBeCloseTo(28);
  });
  it('con zoom se arrastra hasta 72 px más allá del margen', () => {
    const v = limitarVista({ escala: 40, x: 500, y: -5000 }, lienzo);
    expect(v.x).toBe(28 + 72);
    expect(v.y).toBe(1000 - 28 - 72 - 50 * 40);
  });
  it('sin acotar conserva el alejamiento del 60 % y el desplazamiento libre', () => {
    const libre = { ...lienzo, acotada: false };
    expect(escalaMinimaPermitida(libre)).toBeCloseTo(18.88 * 0.6);
    expect(limitarVista({ escala: 40, x: 500, y: 0 }, libre).x).toBe(500);
  });
});
