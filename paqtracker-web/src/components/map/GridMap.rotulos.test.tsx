// @vitest-environment jsdom
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { datosRubrica, objetoMapa, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { ALMACENES } from '../../config/dominio';
import { GridMap } from './GridMap';

// Rótulos legibles (C22, C28): las cifras de unidades que coinciden se separan; nunca se ocultan.

beforeEach(prepararEntornoMapa);
afterEach(cleanup);

const plantilla = datosRubrica().flota.find((u) => u.estado === 'EN_RUTA')!;
const unidad = (codigo: string, x: number, y: number) => ({ ...plantilla, codigo, posicion: { x, y }, paradas: [], ruta: [] });
const mapa = (unidades: ReturnType<typeof unidad>[]) =>
  renderConDatos(
    <GridMap unidades={unidades} destinos={[]} bloqueos={[]} seleccion={null} riesgo={{ rojo: 0, ambar: 0 }} onSeleccionar={() => {}} onAbrirIncidencias={() => {}} acotada />,
  );

type Caja = { x0: number; x1: number; y0: number; y1: number };
const numeros = (e: Element) => (e.getAttribute('transform') ?? 'translate(0, 0)').match(/-?[\d.]+/g)!.map(Number);
const cajaDeTexto = (texto: Element, x: number, y: number): Caja => {
  const ancho = Math.max(24, texto.textContent!.length * 7);
  const inicio = x + Number(texto.getAttribute('x'));
  const x0 = texto.getAttribute('text-anchor') === 'end' ? inicio - ancho : inicio;
  return { x0, x1: x0 + ancho, y0: y - 10, y1: y + 8 };
};
/** Rótulo de carga en el lienzo: unidad + desplazamiento del rótulo + texto. */
const rotuloDe = (contenedor: HTMLElement, codigo: string) => {
  const objeto = objetoMapa(contenedor, `vehiculo:${codigo}`)!;
  const [ux, uy] = numeros(objeto);
  const grupo = objeto.querySelector('[data-rotulo-unidad]')!;
  const [, dy] = numeros(grupo);
  const texto = grupo.querySelector('text')!;
  return { ...cajaDeTexto(texto, ux, uy + dy), texto: texto.textContent };
};
const seCruzan = (a: Caja, b: Caja) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('GridMap · rótulos sin encimarse', () => {
  it('tres unidades en el mismo nodo muestran su código y carga sin encimarse', () => {
    const { container } = mapa([unidad('A-01', 35, 20), unidad('A-02', 35, 20), unidad('A-03', 35, 20)]);
    const cajas = ['A-01', 'A-02', 'A-03'].map((c) => rotuloDe(container, c));
    cajas.forEach((c, i) => expect(c.texto).toMatch(new RegExp(`^A-0${i + 1} · \\d+/\\d+$`)));
    expect(seCruzan(cajas[0], cajas[1])).toBe(false);
    expect(seCruzan(cajas[0], cajas[2])).toBe(false);
    expect(seCruzan(cajas[1], cajas[2])).toBe(false);
  });

  it('el stock de un almacén no queda bajo una unidad que está a su derecha (C22)', () => {
    const intermedio = ALMACENES.find((a) => a.id === 'INTERMEDIO_2')!;
    const { x, y } = intermedio.ubicacion;
    const { container } = mapa([unidad('A-01', x + 4, y)]);
    const objeto = objetoMapa(container, 'almacen:INTERMEDIO_2')!;
    const [ax, ay] = numeros(objeto);
    const texto = objeto.querySelector('text')!;
    const ancho = texto.textContent!.length * 7;
    const anclaje = texto.getAttribute('text-anchor');
    const inicio = ax + Number(texto.getAttribute('x'));
    const x0 = anclaje === 'end' ? inicio - ancho : anclaje === 'middle' ? inicio - ancho / 2 : inicio;
    const base = ay + Number(texto.getAttribute('y'));
    const [ux, uy] = numeros(objetoMapa(container, 'vehiculo:A-01')!);
    expect(seCruzan({ x0, x1: x0 + ancho, y0: base - 15, y1: base + 3 }, { x0: ux - 11, x1: ux + 11, y0: uy - 11, y1: uy + 11 })).toBe(false);
  });

  it('la carga de una unidad junto al central no tapa el nombre del almacén', () => {
    const central = ALMACENES.find((a) => a.id === 'CENTRAL')!;
    const { container } = mapa([unidad('A-01', central.ubicacion.x + 1, central.ubicacion.y)]);
    const objeto = objetoMapa(container, 'almacen:CENTRAL')!;
    const [ax, ay] = numeros(objeto);
    const nombre = cajaDeTexto(objeto.querySelector('text')!, ax, ay);
    expect(seCruzan(rotuloDe(container, 'A-01'), nombre)).toBe(false);
  });
});
