// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AHORA_MS, datosRubrica, objetoMapa, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { ALMACENES } from '../../config/dominio';
import type { AlmacenOperacion } from '../../types/operacion';
import { GridMap } from './GridMap';

// Rótulos legibles (C22): cada unidad lleva solo su código, siempre en el mismo sitio; las unidades que
// coinciden en la misma calle y sentido se dibujan una al costado de otra, sin encimarse.

beforeEach(prepararEntornoMapa);
afterEach(cleanup);

const plantilla = datosRubrica().flota.find((u) => u.estado === 'EN_RUTA')!;
const unidad = (codigo: string, x: number, y: number, extra: Partial<typeof plantilla> = {}) => ({
  ...plantilla,
  codigo,
  posicion: { x, y },
  paradas: [],
  ruta: [],
  ...extra,
});
// Con stock, el rótulo de un intermedio lleva dos líneas (nombre y porcentaje); el central no tiene tope.
const almacenes: AlmacenOperacion[] = [
  { id: 'CENTRAL', stock: null, capacidad: null, porcentajeStock: null, nivelStock: null, stockBajo: false },
  { id: 'INTERMEDIO_1', stock: 40, capacidad: 100, porcentajeStock: 40, nivelStock: 'AMBAR', stockBajo: false },
  { id: 'INTERMEDIO_2', stock: 10, capacidad: 100, porcentajeStock: 10, nivelStock: 'ROJO', stockBajo: true },
];
const mapa = (unidades: ReturnType<typeof unidad>[]) =>
  renderConDatos(
    <GridMap unidades={unidades} almacenes={almacenes} destinos={[]} bloqueos={[]} seleccion={null} riesgo={{ rojo: 0, ambar: 0 }} onSeleccionar={() => {}} onAbrirIncidencias={() => {}} acotada />,
  );

type Caja = { x0: number; x1: number; y0: number; y1: number };
const numeros = (e: Element) => (e.getAttribute('transform') ?? 'translate(0, 0)').match(/-?[\d.]+/g)!.map(Number);
/** Corrimiento del ícono dentro de su grupo (style transform en px). */
const corrimiento = (objeto: Element) => {
  const estilo = (objeto.querySelector('[style]') as HTMLElement | null)?.style.transform ?? '';
  const [dx = 0, dy = 0] = (estilo.match(/-?[\d.]+/g) ?? []).map(Number);
  return { dx, dy };
};
const cajaDeTexto = (texto: Element, x: number, y: number): Caja => {
  const ancho = Math.max(24, texto.textContent!.length * 7);
  const inicio = x + Number(texto.getAttribute('x'));
  const x0 = texto.getAttribute('text-anchor') === 'end' ? inicio - ancho : inicio;
  return { x0, x1: x0 + ancho, y0: y - 10, y1: y + 8 };
};
/** Rótulo de la unidad en el lienzo: unidad + corrimiento en el grupo + desplazamiento del rótulo + texto. */
const rotuloDe = (contenedor: HTMLElement, codigo: string) => {
  const objeto = objetoMapa(contenedor, `vehiculo:${codigo}`)!;
  const [ux, uy] = numeros(objeto);
  const { dx: gx, dy: gy } = corrimiento(objeto);
  const grupo = objeto.querySelector('[data-rotulo-unidad]')!;
  const [rx, ry] = numeros(grupo);
  const texto = grupo.querySelector('text')!;
  return { ...cajaDeTexto(texto, ux + gx + rx, uy + gy + ry), texto: texto.textContent };
};
const seCruzan = (a: Caja, b: Caja) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('GridMap · rótulos sin encimarse', () => {
  it('tres unidades en el mismo nodo quedan una al costado de otra y muestran solo su código', () => {
    const { container } = mapa([unidad('A-01', 35, 20), unidad('A-02', 35, 20), unidad('A-03', 35, 20)]);
    const cajas = ['A-01', 'A-02', 'A-03'].map((c) => rotuloDe(container, c));
    cajas.forEach((c, i) => expect(c.texto).toBe(`A-0${i + 1}`));
    expect(seCruzan(cajas[0], cajas[1])).toBe(false);
    expect(seCruzan(cajas[0], cajas[2])).toBe(false);
    expect(seCruzan(cajas[1], cajas[2])).toBe(false);
    const corrimientos = ['A-01', 'A-02', 'A-03'].map((c) => corrimiento(objetoMapa(container, `vehiculo:${c}`)!));
    expect(new Set(corrimientos.map((c) => `${c.dx},${c.dy}`)).size).toBe(3);
  });

  it('el rótulo de una unidad va siempre a la derecha de su ícono, aunque otra se cruce', () => {
    const { container } = mapa([unidad('A-01', 35, 20), unidad('A-02', 35.1, 20.1, { ruta: [{ x: 35, y: 20 }, { x: 35, y: 30 }] })]);
    for (const codigo of ['A-01', 'A-02']) {
      const grupo = objetoMapa(container, `vehiculo:${codigo}`)!.querySelector('[data-rotulo-unidad]')!;
      const texto = grupo.querySelector('text')!;
      expect(texto.getAttribute('text-anchor')).toBeNull();
      expect(Number(texto.getAttribute('x'))).toBeGreaterThan(0);
    }
  });

  it('una unidad en refrigerio lleva la insignia del tazón y su código; la hora en que vuelve va en el tooltip', () => {
    const desde = new Date(AHORA_MS - 20 * 60_000);
    const vuelve = new Date(AHORA_MS + 40 * 60_000);
    const { container } = mapa([unidad('A-01', 35, 20, { estado: 'EN_REFRIGERIO', refrigerio: { desde, vuelve } })]);
    const objeto = objetoMapa(container, 'vehiculo:A-01')!;
    expect(objeto.querySelector('[data-refrigerio]')).not.toBeNull();
    const textos = [...objeto.querySelectorAll('[data-rotulo-unidad] > text')].map((t) => t.textContent);
    expect(textos).toEqual(['A-01']);
  });

  /** Caja de cada línea del rótulo de un almacén (nombre y, si hay, su porcentaje), en px del lienzo. */
  const cajasDelRotulo = (objeto: Element) => {
    const [ax, ay] = numeros(objeto);
    return [...objeto.querySelectorAll('[data-rotulo-almacen] > text')].map((texto) => {
      const ancho = texto.textContent!.length * 7;
      const anclaje = texto.getAttribute('text-anchor');
      const inicio = ax + Number(texto.getAttribute('x'));
      const x0 = anclaje === 'end' ? inicio - ancho : anclaje === 'middle' ? inicio - ancho / 2 : inicio;
      const base = ay + Number(texto.getAttribute('y'));
      return { x0, x1: x0 + ancho, y0: base - 15, y1: base + 3 };
    });
  };

  it('el stock de un almacén no queda bajo una unidad que está a su derecha (C22)', () => {
    const intermedio = ALMACENES.find((a) => a.id === 'INTERMEDIO_2')!;
    const { x, y } = intermedio.ubicacion;
    const { container } = mapa([unidad('A-01', x + 4, y)]);
    const objeto = objetoMapa(container, 'almacen:INTERMEDIO_2')!;
    const [ux, uy] = numeros(objetoMapa(container, 'vehiculo:A-01')!);
    const cajas = cajasDelRotulo(objeto);
    expect(cajas.map((c) => c.x1 - c.x0)).toHaveLength(2); // nombre y porcentaje, en dos líneas
    for (const caja of cajas) {
      expect(seCruzan(caja, { x0: ux - 11, x1: ux + 11, y0: uy - 11, y1: uy + 11 })).toBe(false);
    }
  });

  it('el rótulo de un almacén con stock lleva el nombre y el porcentaje en dos líneas, más angosto que en una', () => {
    const { container } = mapa([]);
    const objeto = objetoMapa(container, 'almacen:INTERMEDIO_1')!;
    const lineas = [...objeto.querySelectorAll('[data-rotulo-almacen] > text')].map((t) => t.textContent);
    expect(lineas).toEqual(['Interm. 1', '40 %']);
    const [primera, segunda] = [...objeto.querySelectorAll('[data-rotulo-almacen] > text')];
    expect(Number(segunda.getAttribute('y')) - Number(primera.getAttribute('y'))).toBe(14);
    expect(Math.max(...lineas.map((l) => l!.length)) * 7).toBeLessThan('Interm. 1 / 40 %'.length * 7 * 0.7);
  });

  it('el código de una unidad junto al central no tapa el nombre del almacén', () => {
    const central = ALMACENES.find((a) => a.id === 'CENTRAL')!;
    const { container } = mapa([unidad('A-01', central.ubicacion.x + 1, central.ubicacion.y)]);
    const objeto = objetoMapa(container, 'almacen:CENTRAL')!;
    for (const caja of cajasDelRotulo(objeto)) expect(seCruzan(rotuloDe(container, 'A-01'), caja)).toBe(false);
  });
});
