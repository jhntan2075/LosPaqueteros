// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { ModuloOperacion } from './ModuloOperacion';

// El mapa de Operación es un solo recuadro que llena su columna; los controles van en los márgenes que deja la
// ciudad, sin taparla.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const nada = () => {};
/** El mapa mide lo que digan estas cifras (en la prueba, todo elemento observado). */
const mapaDe = (ancho: number, alto: number) =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly alCambiar: ResizeObserverCallback;
      constructor(alCambiar: ResizeObserverCallback) {
        this.alCambiar = alCambiar;
      }
      observe(elemento: Element) {
        this.alCambiar([{ target: elemento, contentRect: { width: ancho, height: alto } } as unknown as ResizeObserverEntry], this as never);
      }
      unobserve() {}
      disconnect() {}
    },
  );
const operacion = (ancho = 1006, alto = 716) => {
  mapaDe(ancho, alto);
  return renderConDatos(<ModuloOperacion subvista="vivo" onCambiarSubvista={nada} />);
};
const caja = (contenedor: HTMLElement, selector: string) => {
  const r = contenedor.querySelector(selector)!;
  const [x, y, ancho, alto] = ['x', 'y', 'width', 'height'].map((a) => Number(r.getAttribute(a)));
  return { x, y, ancho, alto, derecha: x + ancho };
};
const buscador = () => screen.getByRole('search');
const zoom = () => screen.getByRole('button', { name: 'Acercar' }).parentElement!;
const leyenda = () => screen.getByRole('button', { name: 'Capas y leyenda' });

describe('Mapa en un solo recuadro', () => {
  it('la zona del mapa contiene directamente el mapa, sin un recuadro intermedio', () => {
    const { container } = operacion();
    const zona = container.querySelector('[data-zona="mapa"]')!;
    expect(container.querySelector('[data-columna="mapa"]')).toBeNull();
    expect(zona.firstElementChild!.getAttribute('aria-roledescription')).toBe('mapa');
    expect(zona.className).not.toContain('container-type');
  });

  it('alrededor de la ciudad va su marco de 28 px y, fuera, el margen del tema', () => {
    const { container } = operacion(1600, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    const marco = caja(container, 'rect[data-marco]');
    expect(marco.x).toBeCloseTo(ciudad.x - 28);
    expect(marco.ancho).toBeCloseTo(ciudad.ancho + 56);
    expect(container.querySelector('rect[data-marco]')!.getAttribute('class')).toContain('fill-fuera-mapa');
    expect(container.querySelector('[aria-roledescription="mapa"]')!.className).toContain('bg-margen-mapa');
  });
});

describe('Controles en los márgenes', () => {
  it('con márgenes amplios los controles van con su nombre, apilados, y la ciudad queda centrada', () => {
    const { container } = operacion(1600, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    expect(ciudad.x).toBeCloseTo(1600 - ciudad.derecha);
    expect(ciudad.x).toBeGreaterThanOrEqual(168);
    expect(ciudad.alto).toBeCloseTo(716 - 56);
    expect(buscador().className).toContain('w-52');
    expect(screen.getByPlaceholderText('Pedido, unidad o almacén')).toBeTruthy();
    expect(leyenda().closest('.flex-col')).toBeTruthy();
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
    expect(zoom().style.right).toBe('8px');
  });

  it('si el buscador completo no cabe al centrar, la ciudad se corre sin achicarse', () => {
    // 1366 × 768 con la barra cerrada: sobran 179 px por lado y el buscador pide 216.
    const { container } = operacion(1282, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    expect(buscador().className).toContain('w-52');
    expect(screen.getByPlaceholderText('Pedido, unidad o almacén')).toBeTruthy();
    expect(ciudad.alto).toBeCloseTo(716 - 56);
    // Se corre solo lo justo para el buscador.
    expect(ciudad.x).toBeCloseTo(216);
    expect(1282 - ciudad.derecha).toBeGreaterThanOrEqual(56);
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
  });

  it('con márgenes angostos quedan como íconos en un carril a cada lado, fuera de la ciudad', () => {
    const { container } = operacion(1006, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    expect(ciudad.x).toBeGreaterThanOrEqual(56);
    expect(ciudad.derecha).toBeLessThanOrEqual(1006 - 56);
    expect(buscador().className).toContain('w-11');
    expect(buscador().className).toContain('focus-within:w-52');
    expect(leyenda().querySelector('span')!.className).toContain('sr-only');
    expect(leyenda().getAttribute('title')).toBe('Capas y leyenda');
    expect(screen.getByLabelText('Buscar pedido o unidad en el mapa')).toBeTruthy();
    // Sin esto el mapa toma el clic sobre la lupa como un arrastre y el campo no se abre.
    expect(buscador().hasAttribute('data-sin-zoom')).toBe(true);
    expect(zoom().style.right).toBe('8px');
  });

  it('con el panel flotante, el carril derecho queda fuera de él', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_PANELES_FLOTANTES, addEventListener() {}, removeEventListener() {} }));
    mapaDe(1195, 668);
    const { container } = renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    // El panel (360) menos la barra (84) tapa 276 px de la columna.
    expect(zoom().style.right).toBe('284px');
    expect(caja(container, 'rect[data-territorio]').derecha).toBeLessThanOrEqual(1195 - 276 - 56);
  });

  it('en pantalla baja con el panel flotante, el zoom se aparta de la solapa "Ocultar"', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_PANELES_FLOTANTES, addEventListener() {}, removeEventListener() {} }));
    mapaDe(599, 332);
    renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    // 276 tapados por el panel, 8 de aire y los 26 que la solapa asoma sobre el mapa.
    expect(zoom().style.right).toBe('310px');
  });

  it('desde 387 px de alto no hace falta apartarlo: es la solapa la que sube por encima del zoom', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_PANELES_FLOTANTES, addEventListener() {}, removeEventListener() {} }));
    mapaDe(599, 448);
    renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    expect(zoom().style.right).toBe('284px');
    // 387 = 279 que ocupa la columna de zoom desde abajo, 8 de aire y 100 de la solapa.
    expect(screen.getByRole('button', { name: 'Ocultar panel' }).className).toContain('top-[max(0px,min(30%,calc(100%_-_387px)))]');
  });

  it('en celular no cambia: buscador completo y controles en fila', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: consulta === CONSULTA_CELULAR || consulta === CONSULTA_PANELES_FLOTANTES,
      addEventListener() {},
      removeEventListener() {},
    }));
    operacion(375, 683);
    expect(buscador().className).toContain('w-52');
    expect(zoom().style.right).toBe('16px');
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
  });
});
