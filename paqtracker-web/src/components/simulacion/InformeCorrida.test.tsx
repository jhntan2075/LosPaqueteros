// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorVersionNueva, descargarInformePdf } from '../../lib/informePdf';
import { clienteApi, ErrorDeApi } from '../../services/clienteApi';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { EjecucionApi } from '../../types/api';
import { InformeCorrida } from './InformeCorrida';

// El informe en vivo como tablero (misma estructura que la corrida guardada) y el error del PDF: si el módulo de
// jsPDF ya no existe en el servidor (despliegue nuevo con la página abierta), se ofrece recargar, no reintentar.

vi.mock('../../lib/informePdf', async (original) => ({
  ...(await original<typeof import('../../lib/informePdf')>()),
  descargarInformePdf: vi.fn(async () => {}),
}));

const ejecucion: EjecucionApi = {
  id: 'sim-1',
  nombre: 'Simulación 5 días',
  tipoEscenario: 'SIMULACION_PERIODO',
  estado: 'FINALIZADA',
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

beforeEach(() => {
  prepararEntornoMapa();
  vi.spyOn(clienteApi, 'planEstable').mockRejectedValue(new ErrorDeApi(404, 'No existe'));
});
afterEach(() => {
  cleanup();
  vi.mocked(descargarInformePdf).mockReset();
  vi.restoreAllMocks();
});

const montar = (estado: 'COMPLETADA' | 'COLAPSO' = 'COMPLETADA') =>
  renderConDatos(<InformeCorrida ejecucion={ejecucion} estado={estado} onVolverACorrida={() => {}} onNuevaCorrida={() => {}} />, datosRubrica());

describe('Informe de la corrida · tablero', () => {
  it('empieza por cómo terminó, sigue con los indicadores y el reparto de pedidos, y dibuja los semáforos como barras', () => {
    montar();
    const veredicto = screen.getByRole('region', { name: 'Cómo terminó la corrida' });
    expect(veredicto.textContent).toMatch(/^Completó los 5 días simulados: entregó \d+ de \d+ pedidos/);
    expect(veredicto.textContent).toMatch(/corrió .* a ×180/);
    const indicadores = screen.getByRole('region', { name: 'Indicadores' });
    expect(veredicto.compareDocumentPosition(indicadores) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(indicadores).getByText('Reparto de los pedidos')).toBeTruthy();
    // Los semáforos salen como barras con su texto, no como filas que se parten.
    expect(document.querySelectorAll('[data-barra-rangos]').length).toBeGreaterThan(0);
    expect(screen.queryByText('Semáforo de tiempo restante')).toBeNull();
    expect(screen.getByText('justo < 40 % · urgente < 15 %')).toBeTruthy();
  });

  it('en el colapso la frase va en rojo y dice cuándo colapsó', () => {
    montar('COLAPSO');
    const veredicto = screen.getByRole('region', { name: 'Cómo terminó la corrida' });
    expect(veredicto.getAttribute('data-veredicto')).toBe('critical');
    expect(veredicto.textContent).toMatch(/^Colapsó el /);
  });
});

describe('Informe de la corrida · error del PDF', () => {
  it('si el módulo del PDF ya no está en el servidor, ofrece recargar la página', async () => {
    vi.mocked(descargarInformePdf).mockRejectedValue(new ErrorVersionNueva());
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Exportar informe (PDF)' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/Hay una versión nueva de PaqTracker/);
    expect(within(alerta).getByRole('button', { name: 'Recargar página' })).toBeTruthy();
    expect(within(alerta).queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('otro error ofrece reintentar', async () => {
    vi.mocked(descargarInformePdf).mockRejectedValue(new Error('falló'));
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Exportar informe (PDF)' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/No se pudo generar el PDF del informe/);
    expect(within(alerta).getByRole('button', { name: 'Reintentar' })).toBeTruthy();
  });
});
