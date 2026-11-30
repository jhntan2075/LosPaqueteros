// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as clienteStomp from './services/clienteStomp';
import { datosRubrica, prepararEntornoMapa } from './test/rubrica/escenario';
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
  it.each(['operacion', 'pedidos', 'metricas'])('%s no muestra la versión ni los totales al pie', (tab) => {
    const { container } = abrir(tab);
    expect(container.textContent).not.toMatch(/v\d+\.\d+\.\d+|actualizado hace|bloqueos activos\s*\d/);
  });

  it.each(['pedidos', 'metricas'])('en %s la barra superior dice si no hay conexión', (tab) => {
    vivo.conectado = false;
    abrir(tab);
    // Operación sigue montada pero oculta: su aviso sobre el mapa no cuenta.
    expect(screen.getAllByText('Sin conexión').filter((e) => !e.closest('.hidden'))).toHaveLength(1);
  });
});
