// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { clienteApi } from './services/clienteApi';
import * as clienteStomp from './services/clienteStomp';
import { datosRubrica, prepararEntornoMapa } from './test/rubrica/escenario';
import type { EjecucionApi } from './types/api';
import type { DatosOperacion } from './types/operacion';

// Ninguna pantalla lleva barra inferior: sus totales están en cada módulo y la versión, en el login. Si se pierde
// la conexión lo sigue diciendo la barra superior.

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

  it('en pedidos la barra superior dice si no hay conexión', () => {
    const tab = 'pedidos';
    vivo.conectado = false;
    abrir(tab);
    // Operación sigue montada pero oculta: su aviso sobre el mapa no cuenta.
    expect(screen.getAllByText('Sin conexión').filter((e) => !e.closest('.hidden'))).toHaveLength(1);
  });
});

describe('Barra superior en Simulación', () => {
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

  it('al configurar una simulación mantiene visibles los títulos de todas las secciones', () => {
    abrir('simulacion');
    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    for (const nombre of ['Operación', 'Pedidos', 'Configuración']) {
      expect(within(nav.getByRole('button', { name: nombre })).getByText(nombre).className).toContain('xl:not-sr-only');
    }
    expect(within(nav.getByRole('button', { name: 'Simulación' })).getByText('Simulación').className).toContain('lg:not-sr-only');
  });

  it('solo reduce las demás pestañas a íconos cuando hay una corrida de simulación abierta', async () => {
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(ejecucionEnCurso);
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=sim-1');
    render(<App />);
    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    await waitFor(() => {
      expect(within(nav.getByRole('button', { name: 'Operación' })).getByText('Operación').className).toBe('sr-only');
    });
    expect(within(nav.getByRole('button', { name: 'Simulación' })).getByText('Simulación').className).toContain('lg:not-sr-only');
  });
});

describe('Pestaña Métricas eliminada', () => {
  it('ya no está en la barra y un enlace viejo abre Operación', () => {
    abrir('metricas');

    const nav = within(screen.getByRole('navigation', { name: 'Navegación principal' }));
    expect(nav.queryByRole('button', { name: 'Métricas' })).toBeNull();
    expect(screen.queryByText('Métricas de la operación')).toBeNull();
    expect(nav.getByRole('button', { name: 'Operación' }).getAttribute('aria-current')).toBe('page');
  });
});
