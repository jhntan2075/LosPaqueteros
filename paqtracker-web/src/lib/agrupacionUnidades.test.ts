import { describe, expect, it } from 'vitest';
import { PASO_GRUPO_PX, agruparUnidades, type UnidadParaAgrupar } from './agrupacionUnidades';

// Unidades que coinciden en pantalla se abren una al lado de la otra en vez de encimarse, sin importar si
// salen hacia el mismo lado.

const ESTE = '';
const OESTE = 'scale(-1, 1)';
const NORTE = 'rotate(-90)';

const unidad = (codigo: string, x: number, y: number, sentido = ESTE): UnidadParaAgrupar => ({ codigo, p: { x, y }, sentido });
const agrupar = (unidades: UnidadParaAgrupar[], previos = new Map<string, string>()) => agruparUnidades(unidades, previos);

describe('agruparUnidades', () => {
  it('una unidad sola no se mueve', () => {
    expect(agrupar([unidad('A-01', 100, 100)]).size).toBe(0);
  });

  it('unidades lejanas no se agrupan', () => {
    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 160, 100)]).size).toBe(0);
  });

  it('dos que salen juntas hacia el mismo lado horizontal quedan una bajo la otra', () => {
    const lugares = agrupar([unidad('A-01', 100, 100), unidad('A-02', 100, 100)]);

    expect(lugares.get('A-01')).toMatchObject({ dx: 0, dy: -PASO_GRUPO_PX / 2 });
    expect(lugares.get('A-02')).toMatchObject({ dx: 0, dy: PASO_GRUPO_PX / 2 });
  });

  it('dos que salen juntas hacia lados distintos también se separan, lado a lado', () => {
    const lugares = agrupar([unidad('A-01', 100, 100, ESTE), unidad('M-01', 100, 100, NORTE)]);

    expect(lugares.get('A-01')).toMatchObject({ dx: -PASO_GRUPO_PX / 2, dy: 0 });
    expect(lugares.get('M-01')).toMatchObject({ dx: PASO_GRUPO_PX / 2, dy: 0 });
  });

  it('este y oeste en el mismo punto no se encimarían: se abren lado a lado', () => {
    const lugares = agrupar([unidad('A-01', 100, 100, ESTE), unidad('A-02', 100, 100, OESTE)]);

    expect(lugares.get('A-01')!.dx).not.toBe(lugares.get('A-02')!.dx);
    expect(lugares.get('A-01')!.dy).toBe(0);
  });

  it('las que suben o bajan juntas quedan lado a lado con sus códigos en columna', () => {
    const lugares = agrupar([unidad('A-01', 100, 100, NORTE), unidad('A-02', 100, 100, NORTE), unidad('A-03', 100, 100, NORTE)]);

    expect([...lugares.values()].map((l) => l.dx)).toEqual([-PASO_GRUPO_PX, 0, PASO_GRUPO_PX]);
    expect(new Set([...lugares.values()].map((l) => l.rotuloDy)).size).toBe(3);
  });

  it('seis unidades en el mismo punto quedan todas con un lugar distinto', () => {
    const lugares = agrupar(Array.from({ length: 6 }, (_, i) => unidad(`A-0${i + 1}`, 100, 100, i % 2 ? NORTE : ESTE)));

    expect(lugares.size).toBe(6);
    expect(new Set([...lugares.values()].map((l) => l.dx)).size).toBe(6);
  });

  it('el grupo no se deshace con una separación pequeña, sino al alejarse de verdad', () => {
    const previos = new Map<string, string>();
    agrupar([unidad('A-01', 100, 100), unidad('A-02', 100, 100)], previos);

    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 118, 100)], previos).size).toBe(2);
    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 140, 100)], previos).size).toBe(0);
  });

  it('sin grupo previo, 18 px ya no cuenta como juntas', () => {
    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 118, 100)]).size).toBe(0);
  });
});
