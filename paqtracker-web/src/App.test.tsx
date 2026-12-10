// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clienteApi } from './services/clienteApi';
import * as clienteStomp from './services/clienteStomp';
import { datosRubrica, prepararEntornoMapa, prepararEntornoMapaDe } from './test/rubrica/escenario';
import type { EjecucionApi } from './types/api';
import type { DatosOperacion } from './types/operacion';

// Ninguna pantalla lleva barra inferior: sus totales están en cada módulo y la versión, en el login. Si se pierde
// la conexión lo sigue diciendo el indicador junto a los relojes.

const vivo = vi.hoisted(() => ({ datos: null as unknown, conectado: true }));
vi.mock('./hooks/useDatosOperacion', async (original) => ({
  ...(await original<typeof import('./hooks/useDatosOperacion')>()),
  useEjecucionEnVivo: () => ({ datos: vivo.datos as DatosOperacion, error: null, recibidoEnMs: Date.now() }),
}));
vi.mock('./hooks/useConexionStomp', () => ({ useConexionStomp: () => vivo.conectado }));

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  vivo.datos = datosRubrica();
  vivo.conectado = true;
  // Sin API: las consultas quedan pendientes y no hay tópicos.
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  vi.spyOn(clienteStomp, 'suscribir').mockReturnValue(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const abrir = (tab: string) => {
  window.history.replaceState(null, '', `/?tab=${tab}`);
  return render(<App />);
};

describe('Sin barra inferior', () => {
  it.each(['operacion', 'pedidos'])('%s no muestra la versión ni los totales al pie', (tab) => {
    const { container } = abrir(tab);
    expect(container.textContent).not.toMatch(/v\d+\.\d+\.\d+|actualizado hace|bloqueos activos\s*\d/);
  });

  it('en pedidos el encabezado dice si no hay conexión', () => {
    const tab = 'pedidos';
    vivo.conectado = false;
    abrir(tab);
    // Operación sigue montada pero oculta: su aviso sobre el mapa no cuenta.
    expect(screen.getAllByText('Sin conexión').filter((e) => !e.closest('.hidden'))).toHaveLength(1);
  });
});

describe('Navegación y corrida en Simulación', () => {
  const ejecucionEnCurso: EjecucionApi = {
    id: 'sim-1',
    nombre: 'Simulación 5 días',
    tipoEscenario: 'SIMULACION_PERIODO',
    estado: 'EN_CURSO',
    algoritmo: 'GA',
    fechaInicio: '2026-03-03',
    horaInicio: '00:00:00',
    dias: 5,
    relojSimulado: null,
    relojReal: null,
    parametros: { saltoConsumoScSegundos: 1, saltoAlgoritmoSaMinutos: 30, factorAceleracionK: 180, fraccionSemaforoRojo: 0.15, fraccionSemaforoAmbar: 0.4 },
    indicadores: null,
    flota: { autos: 10, motos: 15, bicicletas: 12 },
    historica: false,
    resultado: null,
  };

  it('la navegación es un riel plegado, sin barra superior ni botón para abrirlo', () => {
    abrir('simulacion');
    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(screen.getAllByRole('navigation', { name: 'Navegación principal' })).toHaveLength(1);
    for (const nombre of ['Operación', 'Pedidos', 'Simulación', 'Configuración']) {
      expect(within(nav.getByRole('button', { name: nombre })).getByText(nombre).className).toContain('sr-only');
    }
    expect(screen.getByRole('navigation', { name: 'Navegación principal' }).getAttribute('data-desplegado')).toBe('false');
  });

  it('con una corrida abierta sus tiempos y la conexión flotan sobre el mapa, bajo la barra de la corrida', async () => {
    // Pantalla ancha: los tiempos caben a la izquierda de la ciudad sin taparla.
    prepararEntornoMapaDe(1900, 800);
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(ejecucionEnCurso);
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=sim-1');
    const { container } = render(<App />);
    await waitFor(() => {
      expect(container.querySelector('[data-hueco-relojes]')?.textContent).toMatch(/Simulación/);
    });
    // La conexión va en la barra de la corrida, siempre a la vista; la tarjeta no la repite.
    expect(container.querySelector('[data-franja="modo"] [data-conexion]')?.textContent).toContain('Conectado');
    expect(container.querySelector('[data-tiempos="en-linea"]')).toBeNull();
  });
});

describe('Tiempos de la operación', () => {
  it('Operación los lleva en una tarjeta flotante sobre el mapa, con la conexión escrita bajo el turno', () => {
    // Pantalla ancha: los tiempos caben a la izquierda de la ciudad sin taparla.
    prepararEntornoMapaDe(1900, 800);
    const { container } = abrir('operacion');
    const mapa = within(container.querySelector<HTMLElement>('[data-zona="mapa"]')!);
    const tiempos = mapa.getByRole('group', { name: 'Tiempo y conexión' });
    expect(within(tiempos).getByRole('group', { name: 'Reloj de la operación día a día' })).toBeTruthy();
    expect(within(tiempos).getByText('Conectado')).toBeTruthy();
  });

  it('las páginas los llevan a la derecha de su encabezado', () => {
    abrir('configuracion');
    const encabezado = screen.getByRole('heading', { level: 1, name: 'Configuración' }).closest('header')!;
    expect(within(encabezado).getByRole('group', { name: 'Reloj de la operación día a día' })).toBeTruthy();
    expect(within(encabezado).getByText('Conectado')).toBeTruthy();
  });

  it('la lista de Simulaciones también lleva el reloj del día a día y la conexión en su encabezado', () => {
    abrir('simulacion');
    const encabezado = screen.getByRole('heading', { level: 1, name: 'Simulaciones' }).closest('header')!;
    expect(within(encabezado).getByRole('group', { name: 'Reloj de la operación día a día' })).toBeTruthy();
    expect(within(encabezado).getByText('Conectado')).toBeTruthy();
  });
});

describe('Pestaña Métricas eliminada', () => {
  it('ya no está en la navegación y un enlace viejo abre Operación', () => {
    abrir('metricas');

    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(nav.queryByRole('button', { name: 'Métricas' })).toBeNull();
    expect(screen.queryByText('Métricas de la operación')).toBeNull();
    expect(nav.getByRole('button', { name: 'Operación' }).getAttribute('aria-current')).toBe('page');
  });
});
