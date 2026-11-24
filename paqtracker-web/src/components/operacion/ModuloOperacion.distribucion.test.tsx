// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../../services/clienteApi';
import { CONSULTA_BARRA_ANGOSTA, CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { ALTO_MAPA, ANCHO_MAPA, objetoMapa, pedidosColaRubrica, posicionEnPantalla, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { montarOperacion, renderConDatos } from '../../test/rubrica/montaje';
import { ModuloOperacion } from './ModuloOperacion';

// Distribución de Operación: pulso arriba, estado a la izquierda, mapa al centro, panel y barra a la
// derecha. Los atajos se disparan desde `document.body`, como llegan en el navegador.

/** El panel ya no tapa el mapa: se centra en el lienzo completo. */
const CENTRO_LIBRE = { x: ANCHO_MAPA / 2, y: ALTO_MAPA / 2 };

beforeEach(() => {
  localStorage.clear();
  prepararEntornoMapa();
  vi.spyOn(clienteApi, 'detallePedido').mockResolvedValue({ hitos: [] } as never);
  vi.spyOn(clienteApi, 'estimarAverias').mockResolvedValue([]);
  vi.spyOn(clienteApi, 'listarPedidos').mockResolvedValue(pedidosColaRubrica());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const estado = () => screen.queryByRole('complementary', { name: 'Estado de la operación' });
const panel = () => screen.queryByRole('complementary', { name: 'Incidencias, flota y bitácora' });
const teclear = (key: string) => fireEvent.keyDown(document.body, { key });

/** Clic sin arrastre sobre un objeto del mapa, como lo interpreta GridMap. */
function tocar(elemento: Element) {
  fireEvent.pointerDown(elemento, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
  fireEvent.pointerUp(elemento, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
}

// El centrado se anima (~200 ms): se espera a que la vista llegue a destino.
async function esperarCentrado(contenedor: HTMLElement, id: string) {
  await waitFor(() => {
    const p = posicionEnPantalla(objetoMapa(contenedor, id)!);
    expect(p.x).toBeCloseTo(CENTRO_LIBRE.x, 0);
    expect(p.y).toBeCloseTo(CENTRO_LIBRE.y, 0);
  });
}

describe('Operación · distribución', () => {
  it('E01 · los dos paneles empiezan cerrados', () => {
    montarOperacion();
    expect(estado()).toBeNull();
    expect(panel()).toBeNull();
    expect(screen.getByRole('button', { name: /^Abrir estado de la operación/ })).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Paneles del mapa' })).toBeTruthy();
  });

  it('Operación ofrece Flota, Pedidos, Almacenes y Bitácora', () => {
    montarOperacion();
    // Sin la insignia de conteo (aria-hidden): el nombre de cada pestaña.
    expect(screen.getAllByRole('tab').map((t) => t.querySelector('span:not([aria-hidden])')?.textContent)).toEqual(['Flota', 'Pedidos', 'Almacenes', 'Bitácora']);
  });

  it('los indicadores están una sola vez, fuera del mapa', () => {
    montarOperacion();
    expect(screen.getAllByRole('region', { name: 'Ocupación global' })).toHaveLength(1);
    expect(screen.getByRole('region', { name: 'Resultados del día' })).toBeTruthy();
  });

  it('[ abre y cierra el estado y se recuerda', () => {
    const { unmount } = montarOperacion();
    teclear('[');
    expect(estado()).toBeTruthy();
    unmount();
    montarOperacion();
    expect(estado()).toBeTruthy();
    teclear('[');
    expect(estado()).toBeNull();
  });

  it('] abre el panel derecho en Flota y lo cierra', () => {
    montarOperacion();
    teclear(']');
    expect(within(panel()!).getByRole('heading', { name: 'Flota' })).toBeTruthy();
    teclear(']');
    expect(panel()).toBeNull();
  });

  it('los atajos no actúan mientras se escribe', () => {
    montarOperacion();
    fireEvent.keyDown(screen.getByLabelText('Buscar pedido o unidad en el mapa'), { key: '[' });
    expect(estado()).toBeNull();
  });

  it('/ enfoca el buscador y ? abre la ayuda', () => {
    montarOperacion();
    teclear('/');
    expect(document.activeElement).toBe(screen.getByLabelText('Buscar pedido o unidad en el mapa'));
    (document.activeElement as HTMLElement).blur();
    teclear('?');
    expect(screen.getByRole('dialog', { name: 'Ayuda · Operación' })).toBeTruthy();
    teclear('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('L abre la leyenda; Esc la cierra sin quitar la selección', () => {
    const { container } = montarOperacion();
    tocar(objetoMapa(container, 'vehiculo:A-01')!);
    teclear('l');
    expect(screen.getByRole('region', { name: 'Capas y leyenda' })).toBeTruthy();
    teclear('Escape');
    expect(screen.queryByRole('region', { name: 'Capas y leyenda' })).toBeNull();
    expect(within(panel()!).getByRole('heading', { name: /Auto A-01/ })).toBeTruthy();
    teclear('Escape');
    expect(within(panel()!).getByRole('heading', { name: 'Flota' })).toBeTruthy();
  });

  it('F activa el modo enfoque y otra F lo quita', () => {
    montarOperacion();
    teclear('f');
    expect(screen.queryByRole('tablist', { name: 'Paneles del mapa' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Modo enfoque' }).getAttribute('aria-pressed')).toBe('true');
    teclear('F');
    expect(screen.getByRole('tablist', { name: 'Paneles del mapa' })).toBeTruthy();
  });

  it('seguir una unidad la centra y mover el mapa a mano lo cancela', async () => {
    const { container } = montarOperacion();
    tocar(objetoMapa(container, 'vehiculo:A-01')!);
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Seguir en el mapa' }));
    expect(screen.getByRole('status', { name: 'Siguiendo A-01' })).toBeTruthy();
    await esperarCentrado(container, 'vehiculo:A-01');
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    expect(screen.queryByRole('status', { name: 'Siguiendo A-01' })).toBeNull();
  });

  it('enlaces viejos ?panel=incidencias abren el panel de estado', () => {
    montarOperacion({ subvista: 'incidencias' });
    expect(estado()).toBeTruthy();
    expect(panel()).toBeNull();
  });

  it('con visible=false no responde a atajos ni muestra el pulso', () => {
    renderConDatos(<ModuloOperacion subvista="vivo" onCambiarSubvista={() => {}} visible={false} />);
    teclear('[');
    expect(estado()).toBeNull();
    expect(screen.queryByRole('region', { name: 'Resultados del día' })).toBeNull();
  });

  it('el mapa queda en una columna con la proporción de la malla', () => {
    const { container } = montarOperacion();
    expect(container.querySelector('[data-columna="mapa"]')!.className).toContain('aspect-[74/54]');
  });

  it('M-1 · la reserva cuenta solo los huecos que hay: 2 con el panel derecho cerrado, 3 con él abierto', () => {
    const { container } = montarOperacion();
    const reserva = () => (container.querySelector('[data-columna="mapa"]') as HTMLElement).style.getPropertyValue('--reserva');
    // franja del estado 44 + barra 64 + 2 separaciones de 8.
    expect(reserva()).toBe('124px');
    teclear(']');
    // + panel 300 + 1 separación más.
    expect(reserva()).toBe('432px');
  });

  it('M-2 · abrir el estado desde un enlace viejo o desde el mapa también se recuerda', () => {
    montarOperacion({ subvista: 'incidencias' });
    expect(localStorage.getItem('paqtracker.estadoAbierto')).toBe('1');
  });

  it('M-5 · "Siguiendo" es un estado oculto hermano de un botón, y cerrar el panel con ✕ cancela el seguimiento', () => {
    const { container } = montarOperacion();
    tocar(objetoMapa(container, 'vehiculo:A-01')!);
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Seguir en el mapa' }));
    const estadoSiguiendo = screen.getByRole('status', { name: 'Siguiendo A-01' });
    expect(estadoSiguiendo.className).toContain('sr-only');
    // Lleva el texto (los lectores anuncian el contenido de un role=status, no solo su etiqueta).
    expect(estadoSiguiendo.textContent).toBe('Siguiendo A-01');
    expect(estadoSiguiendo.querySelector('button')).toBeNull();
    expect(within(container.querySelector('[data-columna="mapa"]') as HTMLElement).getByRole('button', { name: 'Dejar de seguir' })).toBeTruthy();
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Cerrar panel' }));
    expect(screen.queryByRole('status', { name: 'Siguiendo A-01' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dejar de seguir' })).toBeNull();
  });

  describe('con poco ancho', () => {
    const celular = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === CONSULTA_CELULAR || q === CONSULTA_PANELES_FLOTANTES || q === CONSULTA_BARRA_ANGOSTA, addEventListener() {}, removeEventListener() {} }));
    const tableta = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === CONSULTA_PANELES_FLOTANTES || q === CONSULTA_BARRA_ANGOSTA, addEventListener() {}, removeEventListener() {} }));

    it('M-4 · bajo lg los paneles flotantes no se abren a la vez: abrir uno cierra el otro', () => {
      tableta();
      montarOperacion();
      teclear('[');
      expect(estado()).toBeTruthy();
      teclear(']');
      expect(panel()).toBeTruthy();
      expect(estado()).toBeNull();
      teclear('[');
      expect(estado()).toBeTruthy();
      expect(panel()).toBeNull();
    });

    it('M-4 · con ancho de sobra los dos paneles conviven', () => {
      montarOperacion();
      teclear('[');
      teclear(']');
      expect(estado()).toBeTruthy();
      expect(panel()).toBeTruthy();
    });

    it('V5 · en celular el contenido se apila (mapa arriba, franja del estado y barra de pestañas debajo)', () => {
      celular();
      const { container } = montarOperacion();
      expect(container.querySelector('[data-columna="mapa"]')!.parentElement!.className).toContain('max-sm:flex-col');
      expect(container.querySelector('[data-columna="mapa"]')!.className).toContain('max-sm:h-auto');
      const barra = screen.getByRole('tablist', { name: 'Paneles del mapa' });
      expect(barra.getAttribute('aria-orientation')).toBe('horizontal');
      expect(barra.className).toContain('max-sm:flex-row');
    });

    it('con la barra superior angosta el pulso no va arriba: el panel de estado trae el resumen del día', () => {
      tableta();
      montarOperacion();
      expect(screen.queryByRole('region', { name: 'Resultados del día' })).toBeNull();
      teclear('[');
      expect(within(estado()!).getByRole('region', { name: 'Resultados del día' })).toBeTruthy();
      expect(screen.getAllByRole('region', { name: 'Resultados del día' })).toHaveLength(1);
    });

    it('V5 · en pantalla grande la barra de pestañas es vertical', () => {
      montarOperacion();
      expect(screen.getByRole('tablist', { name: 'Paneles del mapa' }).getAttribute('aria-orientation')).toBe('vertical');
    });
  });
});
