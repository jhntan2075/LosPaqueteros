import { describe, expect, it } from 'vitest';
import { acercarEn, ESCALA_MARCADOR_MAXIMA, ESCALA_MAXIMA, escalaMarcador, escalaMinimaPermitida, limitarVista, nodoEn, pasoCuadricula, proyectar, puntoEnRecorrido, tramoOrtogonal, type Lienzo, type Vista } from './malla';

describe('malla', () => {
  it('proyectar deja el origen (0,0) abajo a la izquierda y la y crece hacia arriba', () => {
    const vista = { escala: 10, x: 20, y: 30 };
    expect(proyectar(vista, { x: 0, y: 0 })).toEqual({ x: 20, y: 30 + 50 * 10 });
    expect(proyectar(vista, { x: 0, y: 50 })).toEqual({ x: 20, y: 30 });
    expect(proyectar(vista, { x: 27, y: 14 }).y).toBeGreaterThan(proyectar(vista, { x: 12, y: 38 }).y);
  });

  it('nodoEn es la inversa de proyectar', () => {
    const vista = { escala: 10, x: 20, y: 30 };
    for (const nodo of [{ x: 0, y: 0 }, { x: 27, y: 14 }, { x: 70, y: 50 }]) {
      const { x, y } = proyectar(vista, nodo);
      expect(nodoEn(vista, x, y)).toEqual(nodo);
    }
  });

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

describe('zoom con la rueda (acercarEn)', () => {
  const lienzo: Lienzo = { ancho: 1400, alto: 1000, margen: 28 };
  const bajoElCursor = (v: Vista, px: number, py: number) => ({ x: (px - v.x) / v.escala, y: (py - v.y) / v.escala });

  it('mantiene fijo el punto de la malla que está bajo el cursor', () => {
    const inicial: Vista = { escala: 10, x: 100, y: 80 };
    const antes = bajoElCursor(inicial, 700, 400);
    const despues = bajoElCursor(acercarEn(inicial, 1.5, 700, 400, lienzo), 700, 400);
    expect(despues.x).toBeCloseTo(antes.x);
    expect(despues.y).toBeCloseTo(antes.y);
  });

  it('al llegar al tope de zoom el punto bajo el cursor sigue ahí: no salta a otra parte', () => {
    // De 70 a 80 px/km (tope) con un factor que pediría 140: el desplazamiento se calcula con la escala que queda.
    const inicial: Vista = { escala: 70, x: -2000, y: -1500 };
    const nueva = acercarEn(inicial, 2, 700, 400, lienzo);
    expect(nueva.escala).toBe(ESCALA_MAXIMA);
    const antes = bajoElCursor(inicial, 700, 400);
    const despues = bajoElCursor(nueva, 700, 400);
    expect(despues.x).toBeCloseTo(antes.x);
    expect(despues.y).toBeCloseTo(antes.y);
  });

  it('en el tope, seguir acercando no mueve la vista', () => {
    const enElTope: Vista = { escala: ESCALA_MAXIMA, x: -2000, y: -1500 };
    expect(acercarEn(enElTope, 1.15, 300, 200, lienzo)).toEqual(enElTope);
  });

  it('escalaMarcador: 1 en la vista completa, crece al acercar y se detiene en su tope', () => {
    expect(escalaMarcador(10, 10)).toBe(1);
    expect(escalaMarcador(6, 10)).toBe(1);
    expect(escalaMarcador(20, 10)).toBeGreaterThan(1);
    expect(escalaMarcador(20, 10)).toBeLessThan(escalaMarcador(40, 10));
    expect(escalaMarcador(40, 10)).toBeCloseTo(ESCALA_MARCADOR_MAXIMA);
    expect(escalaMarcador(80, 10)).toBeCloseTo(ESCALA_MARCADOR_MAXIMA);
  });
});
