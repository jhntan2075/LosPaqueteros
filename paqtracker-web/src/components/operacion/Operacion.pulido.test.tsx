// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { semanticos } from '../../../tailwind.config.js';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES, CONSULTA_PANTALLA_BAJA } from '../../hooks/useConsultaMedios';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { COLOR_RUTA_PENDIENTE, COLOR_RUTA_RECORRIDA } from '../map/simbolos';
import { BarraInstrumentos } from './BarraInstrumentos';
import { ModuloOperacion } from './ModuloOperacion';
import { PanelLateral } from './PanelLateral';

// Pulido de Operación: celular, pantallas bajas y contraste de las rutas.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const nada = () => {};
const medios = (...ciertas: string[]) =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: ciertas.includes(consulta), addEventListener() {}, removeEventListener() {} }));

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('Rutas legibles (WCAG 1.4.11)', () => {
  it('lo recorrido y lo pendiente llegan a 3:1 sobre el lienzo de los dos temas', () => {
    for (const color of [COLOR_RUTA_RECORRIDA, COLOR_RUTA_PENDIENTE]) {
      for (const tema of ['claro', 'oscuro'] as const) {
        expect(contraste(color, semanticos[tema]['lienzo-mapa']), `${color} en ${tema}`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(COLOR_RUTA_RECORRIDA).not.toBe(COLOR_RUTA_PENDIENTE);
  });
});

describe('Celular', () => {
  const operacion = () => renderConDatos(<ModuloOperacion subvista="vivo" onCambiarSubvista={nada} />);

  it('el mapa ocupa todo el alto libre, sin franjas fuera del recuadro', () => {
    medios(CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES);
    const { container } = operacion();
    const recuadro = container.querySelector('[data-columna="mapa"]')!;
    expect(recuadro.className).toContain('h-full w-full');
  });

  it('en pantalla ancha el recuadro conserva la proporción de la malla', () => {
    medios();
    const { container } = operacion();
    expect(container.querySelector('[data-columna="mapa"]')!.className).toContain('70/50');
  });

  it('los controles del mapa van en fila y miden 44 px', () => {
    operacion();
    const acercar = screen.getByRole('button', { name: 'Acercar' });
    expect(acercar.parentElement!.className).toContain('max-sm:flex-row');
    for (const nombre of ['Acercar', 'Alejar', 'Ver la malla completa', 'Solo mapa', 'Ayuda y atajos']) {
      expect(screen.getByRole('button', { name: nombre }).className, nombre).toContain('max-sm:size-11');
    }
    expect(screen.getByRole('button', { name: 'Capas y leyenda' }).parentElement!.parentElement!.innerHTML).toContain('max-sm:h-11');
  });

  it.each([
    ['pedidos', /^Ver detalle del pedido/],
    ['flota', /^Ver detalle de /],
    ['almacenes', /^Ver detalle del almacén/],
  ] as const)('en %s la flecha de cada fila mide 44 px de ancho', (tipo, nombre) => {
    renderConDatos(<PanelLateral variante="columna" seleccion={{ tipo }} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} />, datosRubrica());
    screen.getAllByRole('button', { name: nombre }).forEach((b) => expect(b.className).toContain('max-sm:w-11'));
  });
});

describe('Pantalla baja (celular apaisado)', () => {
  const riel = () => {
    renderConDatos(<BarraInstrumentos forma="riel" activa={null} onSeleccionar={nada} />);
    return screen.getByRole('tab', { name: /^Flota:/ });
  };

  it('la barra cerrada se compacta para que quepan las cinco pestañas', () => {
    medios(CONSULTA_PANTALLA_BAJA);
    const flota = riel();
    expect(flota.querySelector('svg[width="26"]')).toBeTruthy();
    expect(flota.textContent).not.toContain('disponible');
    expect(flota.textContent).toContain('Flota');
  });

  it('con alto suficiente conserva sus líneas', () => {
    medios();
    const flota = riel();
    expect(flota.querySelector('svg[width="44"]')).toBeTruthy();
    expect(flota.textContent).toContain('disponible');
  });
});
