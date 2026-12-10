// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { semanticos } from '../../../tailwind.config.js';
import { COLOR_AVERIA } from '../map/iconosVehiculo';
import { COLOR_BLOQUEO, OPACIDAD_LINEA_BLOQUEO } from '../map/simbolos';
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
const leyenda = () => screen.getByRole('button', { name: 'Leyenda' });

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

const canales = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminancia = (hex: string) => {
  const [r, g, b] = canales(hex).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** Color que se ve al pintar `color` con opacidad `alfa` sobre `fondo`. */
const mezcla = (color: string, fondo: string, alfa: number) =>
  `#${canales(color).map((c, i) => Math.round(c * alfa + canales(fondo)[i] * (1 - alfa)).toString(16).padStart(2, '0')).join('')}`;

describe('Hoja blanca sobre azul', () => {
  it('la ciudad es una hoja con un filete claro y esquinas redondeadas, sin contorno oscuro', () => {
    const { container } = operacion(1600, 716);
    const ciudad = container.querySelector('rect[data-territorio]')!;
    expect(ciudad.getAttribute('stroke')).toBeNull();
    expect(ciudad.getAttribute('class')).toContain('fill-lienzo-mapa');
    expect(ciudad.getAttribute('class')).toContain('stroke-borde-mapa');
    expect(ciudad.getAttribute('stroke-width')).toBe('1');
    expect(ciudad.getAttribute('rx')).toBe('8');
    expect(container.querySelector('rect[data-marco]')!.getAttribute('rx')).toBe('14');
  });

  it('todas las calles usan el mismo azul claro', () => {
    const { container } = operacion(1600, 716);
    const calles = [...container.querySelectorAll('line[stroke="#E2E8F0"]')];
    expect(calles.length).toBeGreaterThan(100);
    expect(calles.every((c) => c.getAttribute('class') === 'stroke-calle-mapa')).toBe(true);
  });

  it('el margen del mapa es el mismo color de página que las demás pantallas en los dos temas (la pantalla no tiene otro color); la ciudad se marca con su filete azul', () => {
    expect(semanticos.claro['margen-mapa']).toBe(semanticos.claro.superficie);
    expect(semanticos.claro['fuera-mapa']).toBe(semanticos.claro.superficie);
    expect(semanticos.oscuro['margen-mapa']).toBe(semanticos.oscuro.superficie);
    expect(semanticos.claro['lienzo-mapa']).toBe('#FFFFFF');
    expect(semanticos.claro['borde-mapa']).toBe('#BFD0F2');
    expect(semanticos.claro['calle-mapa']).toBe('#E4EBF7');
    expect(semanticos.oscuro['lienzo-mapa']).toBe('#0F1729');
    expect(semanticos.oscuro['fuera-mapa']).toBe(semanticos.oscuro['margen-mapa']);
    expect(semanticos.oscuro['calle-mapa']).not.toBe(semanticos.oscuro['lienzo-mapa']);
  });

  it('bloqueos y averías llegan a 3:1 sobre las calles (D03, D12)', () => {
    const calle = semanticos.claro['calle-mapa'];
    expect(contraste(mezcla(COLOR_BLOQUEO, calle, OPACIDAD_LINEA_BLOQUEO), calle)).toBeGreaterThanOrEqual(3.6);
    for (const color of Object.values(COLOR_AVERIA)) expect(contraste(color, calle)).toBeGreaterThanOrEqual(4.8);
  });
});

describe('Controles en los márgenes', () => {
  it('con márgenes amplios los controles van con su nombre, apilados, y la ciudad queda centrada en la pantalla', () => {
    const { container } = operacion(1600, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    // Sobra para el buscador a la izquierda y para la barra (84 px + 12 de margen) y el zoom a la derecha: los márgenes
    // a ambos lados de la ciudad son iguales.
    expect(ciudad.x).toBeCloseTo(1600 - ciudad.derecha);
    expect(ciudad.x).toBeGreaterThanOrEqual(168);
    expect(1600 - ciudad.derecha).toBeGreaterThanOrEqual(96 + 2 * 56);
    expect(ciudad.alto).toBeCloseTo(716 - 56);
    expect(buscador().className).toContain('w-44');
    expect(screen.getByPlaceholderText('Buscar en el mapa')).toBeTruthy();
    expect(leyenda().closest('.flex-col')).toBeTruthy();
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
    expect(zoom().style.right).toBe('108px');
  });

  it('si no sobra para centrarla en la pantalla, se centra en el área que deja la barra y, si tampoco, se corre sin achicarse', () => {
    // Área de 1378 × 716: a cada lado quedan 227 px, pero los relojes (240 px) no caben a la izquierda. La ciudad,
    // limitada por el alto, se corre a la derecha sin achicarse y los relojes siguen como tarjeta al costado.
    const corrida = operacion(1378, 716).container;
    const alCostado = caja(corrida, 'rect[data-territorio]');
    expect(corrida.querySelector('[data-tiempos-sobre-mapa]')).toBeTruthy();
    expect(alCostado.alto).toBeCloseTo(716 - 56);
    expect(alCostado.x - 28).toBeGreaterThanOrEqual(12 + 240 + 8);
    cleanup();
    // Área de 1300 × 716 con barra flotante (96 px): 1204 px libres; el buscador pide 188 px.
    const { container } = operacion(1300, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    expect(buscador().className).toContain('w-44');
    expect(screen.getByPlaceholderText('Buscar en el mapa')).toBeTruthy();
    // Los relojes siguen como tarjeta al costado: la ciudad se corre para no quedar debajo y pierde menos que bajando
    // para dejarles la fila de arriba (84 px).
    expect(container.querySelector('[data-tiempos-sobre-mapa]')).toBeTruthy();
    expect(ciudad.x - 28).toBeGreaterThanOrEqual(12 + 240 + 8);
    expect(ciudad.alto).toBeGreaterThanOrEqual(716 - 84 - 28);
    // Deja libre el sitio del buscador (más baja, la ciudad es más angosta y queda centrada en el resto).
    expect(ciudad.x).toBeGreaterThanOrEqual(188);
    expect(1300 - 96 - ciudad.derecha).toBeGreaterThanOrEqual(56);
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
  });

  it('con márgenes angostos quedan como íconos en un carril a cada lado, fuera de la ciudad', () => {
    const { container } = operacion(1006, 716);
    const ciudad = caja(container, 'rect[data-territorio]');
    expect(ciudad.x).toBeGreaterThanOrEqual(56);
    expect(ciudad.derecha).toBeLessThanOrEqual(1006 - 96 - 56);
    expect(buscador().className).toContain('w-11');
    expect(buscador().className).toContain('focus-within:w-44');
    expect(leyenda().querySelector('span')!.className).toContain('sr-only');
    expect(leyenda().getAttribute('title')).toBe('Leyenda');
    expect(screen.getByLabelText('Buscar pedido o unidad en el mapa')).toBeTruthy();
    // Sin esto el mapa toma el clic sobre la lupa como un arrastre y el campo no se abre.
    expect(buscador().hasAttribute('data-sin-zoom')).toBe(true);
    expect(zoom().style.right).toBe('108px');
  });

  it('con el panel abierto flotante, el zoom y la ciudad quedan fuera de él', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_PANELES_FLOTANTES, addEventListener() {}, removeEventListener() {} }));
    mapaDe(1195, 668);
    const { container } = renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    // El panel (360) + margen derecho (12) reserva 372 px; el zoom queda 12 px a la izquierda (384 px).
    expect(zoom().style.right).toBe('384px');
    expect(caja(container, 'rect[data-territorio]').derecha).toBeLessThanOrEqual(1195 - 372 - 56);
  });

  it('la lengüeta externa va arriba, así el zoom no necesita apartarse extra en pantallas bajas', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_PANELES_FLOTANTES, addEventListener() {}, removeEventListener() {} }));
    mapaDe(599, 332);
    renderConDatos(<ModuloOperacion subvista="resumen" onCambiarSubvista={nada} />);
    expect(zoom().style.right).toBe('384px');
    const lengueta = screen.getByRole('button', { name: 'Ocultar panel' });
    expect(lengueta.getAttribute('data-lengueta')).toBe('derecho');
    expect(lengueta.className).toContain('top-12');
  });

  it('en celular no cambia: buscador completo y controles en fila', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: consulta === CONSULTA_CELULAR || consulta === CONSULTA_PANELES_FLOTANTES,
      addEventListener() {},
      removeEventListener() {},
    }));
    operacion(375, 683);
    expect(buscador().className).toContain('w-44');
    expect(zoom().style.right).toBe('16px');
    expect(leyenda().querySelector('span')!.className).not.toContain('sr-only');
  });
});
