// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../../services/clienteApi';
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
});
