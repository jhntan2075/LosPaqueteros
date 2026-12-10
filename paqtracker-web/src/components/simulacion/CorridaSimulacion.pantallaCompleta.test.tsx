// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAverias } from '../../hooks/useAverias';
import { ContextoAvisos } from '../../hooks/useAvisos';
import { averiasFalsas, datosRubrica, prepararEntornoMapa, prepararEntornoMapaDe } from '../../test/rubrica/escenario';
import type { EjecucionApi } from '../../types/api';
import type { DatosOperacion } from '../../types/operacion';
import { CorridaSimulacion } from './CorridaSimulacion';

// Pantalla completa de la corrida: la franja de control se queda con el mapa y los relojes, que en la barra superior
// no se verían, pasan a una línea bajo la franja. La API del navegador se simula: jsdom no la trae.

const vivo = vi.hoisted(() => ({ datos: null as unknown }));
vi.mock('../../hooks/useDatosOperacion', async (original) => ({
  ...(await original<typeof import('../../hooks/useDatosOperacion')>()),
  useEjecucionEnVivo: () => ({ datos: vivo.datos as DatosOperacion, error: null, recibidoEnMs: Date.now() }),
}));
vi.mock('../../hooks/useConexionStomp', () => ({ useConexionStomp: () => true }));

const ejecucion: EjecucionApi = {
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

const nada = () => {};
// Hueco de la fila flotante del mapa donde la corrida pinta sus relojes.
const ranura = () => document.querySelector<HTMLElement>('[data-hueco-relojes]')!;
const montar = () => {
  vivo.datos = datosRubrica({ tipoEscenario: 'SIMULACION_PERIODO', factorAceleracion: 180 });
  return render(
    <ContextoAverias.Provider value={averiasFalsas()}>
      <ContextoAvisos.Provider value={nada}>
        <CorridaSimulacion ejecucion={ejecucion} onSalir={nada} />
      </ContextoAvisos.Provider>
    </ContextoAverias.Provider>,
  );
};
const modulo = () => document.querySelector<HTMLElement>('[data-area]')!.parentElement!.parentElement!;
const enLinea = () => document.querySelector('[data-tiempos="en-linea"]');

let elementoAmpliado: Element | null = null;
const cambiarElementoAmpliado = (elemento: Element | null) => {
  elementoAmpliado = elemento;
  act(() => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  elementoAmpliado = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => elementoAmpliado });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
});

describe('Simulación · pantalla completa', () => {
  it('el botón está junto a "Solo mapa", sin atajo, y el contenedor reúne la franja y el mapa', () => {
    montar();
    const solo = screen.getByRole('button', { name: 'Solo mapa' });
    const boton = screen.getByRole('button', { name: 'Pantalla completa' });
    expect(solo.nextElementSibling).toBe(boton);
    expect(boton.getAttribute('title')).toBe('Pantalla completa');
    expect(modulo().querySelector('[data-franja="modo"]')).toBeTruthy();
    expect(modulo().querySelector('[data-area]')).toBeTruthy();
  });

  it('pide la pantalla completa sobre el contenedor; los relojes siguen en la tarjeta flotante sobre el mapa, como en pantalla normal', async () => {
    // Pantalla ancha: los tiempos caben a la izquierda de la ciudad sin taparla.
    prepararEntornoMapaDe(1900, 800);
    const pedir = vi.fn(async function (this: HTMLElement) {
      cambiarElementoAmpliado(this);
    });
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, writable: true, value: pedir });
    montar();
    expect(ranura().textContent).not.toBe('');
    expect(enLinea()).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    });
    expect(pedir.mock.contexts[0]).toBe(modulo());
    expect(modulo().contains(ranura())).toBe(true);
    expect(enLinea()).toBeNull();
    expect(ranura().textContent).toMatch(/Fecha y hora simulada/);
    cambiarElementoAmpliado(null);
    expect(enLinea()).toBeNull();
    expect(ranura().textContent).toMatch(/Fecha y hora simulada/);
  });

  it('sin la API del navegador se amplía por CSS, con los relojes en la tarjeta del mapa, y Esc sale', () => {
    // Pantalla ancha: los tiempos caben a la izquierda de la ciudad sin taparla.
    prepararEntornoMapaDe(1900, 800);
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    expect(modulo().className).toContain('fixed inset-0');
    expect(enLinea()).toBeNull();
    expect(ranura().textContent).toMatch(/Fecha y hora simulada/);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(modulo().className).not.toContain('fixed');
    expect(enLinea()).toBeNull();
  });

  it('Detener sigue a mano y su confirmación se ve dentro del módulo ampliado', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Detener simulación' }));
    expect(modulo().contains(screen.getByRole('alertdialog'))).toBe(true);
  });
});
