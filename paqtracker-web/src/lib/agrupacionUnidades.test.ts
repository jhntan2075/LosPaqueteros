import { describe, expect, it } from 'vitest';
import { PASO_GRUPO_PX, RADIO_ABANICO_MIN_PX, UMBRAL_MARCADOR, agruparUnidades, type OpcionesAgrupacion, type UnidadParaAgrupar } from './agrupacionUnidades';

// Unidades que coinciden en pantalla se abren una al lado de la otra en vez de encimarse, sin importar si
// salen hacia el mismo lado.

const ESTE = '';
const OESTE = 'scale(-1, 1)';
const NORTE = 'rotate(-90)';

const unidad = (codigo: string, x: number, y: number, sentido = ESTE): UnidadParaAgrupar => ({ codigo, p: { x, y }, sentido });
const agrupar = (unidades: UnidadParaAgrupar[], previos = new Map<string, string>(), opciones: OpcionesAgrupacion = {}) =>
  agruparUnidades(unidades, previos, opciones).lugares;
const agruparTodo = (unidades: UnidadParaAgrupar[], opciones: OpcionesAgrupacion = {}) =>
  agruparUnidades(unidades, new Map(), opciones);
const juntas = (n: number, x = 100, y = 100) => Array.from({ length: n }, (_, i) => unidad(`A-0${i + 1}`, x, y));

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

  it('el grupo no se deshace con una separación pequeña, sino al alejarse de verdad', () => {
    const previos = new Map<string, string>();
    agrupar([unidad('A-01', 100, 100), unidad('A-02', 100, 100)], previos);

    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 118, 100)], previos).size).toBe(2);
    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 140, 100)], previos).size).toBe(0);
  });

  it('sin grupo previo, 18 px ya no cuenta como juntas', () => {
    expect(agrupar([unidad('A-01', 100, 100), unidad('A-02', 118, 100)]).size).toBe(0);
  });

  it('cuatro unidades juntas se abren una al lado de la otra, sin marcador', () => {
    const { lugares, marcadores } = agruparTodo(juntas(UMBRAL_MARCADOR - 1));

    expect(marcadores).toEqual([]);
    expect(lugares.size).toBe(UMBRAL_MARCADOR - 1);
  });
});

describe('agruparUnidades · marcador desde 5 unidades', () => {
  it('cinco unidades juntas dan un marcador con su número y ninguna se dibuja suelta', () => {
    const { lugares, marcadores } = agruparTodo(juntas(5, 100, 100));

    expect(marcadores).toHaveLength(1);
    expect(marcadores[0]).toMatchObject({ id: 'A-01', codigos: ['A-01', 'A-02', 'A-03', 'A-04', 'A-05'], abierto: false, centro: { x: 100, y: 100 } });
    expect(lugares.size).toBe(0);
  });

  it('el centro del marcador es el promedio de sus unidades', () => {
    const { marcadores } = agruparTodo([unidad('A-01', 100, 100), unidad('A-02', 106, 100), unidad('A-03', 100, 106), unidad('A-04', 106, 106), unidad('A-05', 103, 103)]);

    expect(marcadores[0].centro).toEqual({ x: 103, y: 103 });
  });

  it('abierto, reparte las unidades en un abanico de radio parejo, cada una con su lugar', () => {
    const { lugares, marcadores } = agruparTodo(juntas(8), { abierto: 'A-01' });

    expect(marcadores[0].abierto).toBe(true);
    expect(lugares.size).toBe(8);
    const radios = marcadores[0].anillo.map(({ dx, dy }) => Math.hypot(dx, dy));
    radios.forEach((radio) => expect(radio).toBeCloseTo(radios[0], 6));
    expect(radios[0]).toBeGreaterThanOrEqual(RADIO_ABANICO_MIN_PX);
    expect(new Set(marcadores[0].anillo.map(({ dx, dy }) => `${dx.toFixed(1)},${dy.toFixed(1)}`)).size).toBe(8);
  });

  it('el abanico crece con la cantidad de unidades para que no se toquen', () => {
    const radio = (n: number) => Math.hypot(agruparTodo(juntas(n), { abierto: 'A-01' }).marcadores[0].anillo[0].dx, agruparTodo(juntas(n), { abierto: 'A-01' }).marcadores[0].anillo[0].dy);

    expect(radio(30)).toBeGreaterThan(radio(8));
  });

  it('en el abanico, el rótulo de cada unidad queda hacia afuera, del lado donde está su ícono', () => {
    const { lugares } = agruparTodo(juntas(6), { abierto: 'A-01' });
    const lados = [...lugares.values()].map((l) => l.lado);

    expect(lados).toContain(1);
    expect(lados).toContain(-1);
    expect([...lugares.values()].every((l) => l.rotuloDx === 0 && l.rotuloDy === 0)).toBe(true);
  });

  it('junto al borde derecho, el rótulo de una unidad va hacia adentro y no se sale del lienzo', () => {
    const { lugares } = agruparTodo(juntas(6, 590, 100), { abierto: 'A-01', anchoLienzo: 600 });

    for (const lugar of lugares.values()) {
      const x = 590 + lugar.dx;
      if (x + 44 > 596) expect(lugar.lado).toBe(-1);
    }
    expect([...lugares.values()].some((l) => l.lado === -1)).toBe(true);
  });

  it('junto al borde izquierdo, el rótulo va hacia la derecha', () => {
    const { lugares } = agruparTodo(juntas(6, 10, 100), { abierto: 'A-01', anchoLienzo: 600 });

    for (const lugar of lugares.values()) {
      if (10 + lugar.dx - 44 < 4) expect(lugar.lado).toBe(1);
    }
  });

  it('la unidad seleccionada abre su marcador para que se vea', () => {
    const { marcadores, lugares } = agruparTodo(juntas(6), { seleccionada: 'A-04' });

    expect(marcadores[0].abierto).toBe(true);
    expect(lugares.size).toBe(6);
  });

  it('una selección fuera del marcador no lo abre', () => {
    expect(agruparTodo(juntas(6), { seleccionada: 'Z-99' }).marcadores[0].abierto).toBe(false);
  });

  it('abrir un marcador no abre los demás', () => {
    const lejanas = Array.from({ length: 5 }, (_, i) => unidad(`M-0${i + 1}`, 400, 100));
    const { marcadores } = agruparTodo([...juntas(5), ...lejanas], { abierto: 'A-01' });

    expect(marcadores.map((m) => [m.id, m.abierto])).toEqual([['A-01', true], ['M-01', false]]);
  });

  it('el marcador no se deshace con una separación pequeña, sino al alejarse de verdad', () => {
    const previos = new Map<string, string>();
    agruparUnidades(juntas(5), previos);
    const algoMasLejos = [...juntas(4), unidad('A-05', 100 + 20, 100)];

    expect(agruparUnidades(algoMasLejos, previos).marcadores).toHaveLength(1);
    expect(agruparUnidades([...juntas(4), unidad('A-05', 100 + 40, 100)], previos).marcadores).toHaveLength(0);
  });
});
