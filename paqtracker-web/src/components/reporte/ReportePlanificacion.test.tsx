// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../../services/clienteApi';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { PlanEstableApi } from '../../types/api';
import { ReportePlanificacion } from './ReportePlanificacion';

const planPrueba: PlanEstableApi = {
  ejecucionId: 'S5D-001',
  tipoEscenario: 'SIMULACION_PERIODO',
  algoritmo: 'GA',
  instanteMs: Date.UTC(2026, 11, 8, 0, 0),
  tiempoComputoMs: 26,
  unidadesDespachadas: 2,
  pedidosSinAsignar: [],
  colapso: null,
  rutas: [
    {
      unidad: 'A-01',
      tipo: 'AUTO',
      almacenOrigen: 'CENTRAL',
      salidaMs: Date.UTC(2026, 11, 8, 0, 0),
      regresoMs: Date.UTC(2026, 11, 8, 2, 0),
      distanciaKm: 20,
      carga: 2,
      capacidad: 24,
      paradas: [{ pedido: 'P-1', destino: { x: 10, y: 10 }, cantidad: 2, llegadaMs: Date.UTC(2026, 11, 8, 1, 0), horaLimiteMs: Date.UTC(2026, 11, 8, 6, 0) }],
    },
    {
      unidad: 'B-02',
      tipo: 'BICICLETA',
      almacenOrigen: 'CENTRAL',
      salidaMs: Date.UTC(2026, 11, 8, 0, 0),
      regresoMs: Date.UTC(2026, 11, 8, 5, 10),
      distanciaKm: 38,
      carga: 1,
      capacidad: 4,
      paradas: [{ pedido: 'P-2', destino: { x: 42, y: 18 }, cantidad: 1, llegadaMs: Date.UTC(2026, 11, 8, 1, 35), horaLimiteMs: Date.UTC(2026, 11, 8, 11, 47) }],
    },
  ],
};

beforeEach(() => {
  prepararEntornoMapa();
  vi.spyOn(clienteApi, 'planEstable').mockResolvedValue(planPrueba);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ReportePlanificacion · selección de unidad', () => {
  it('al elegir el último vehículo solo desplaza el contenedor con scroll lo necesario para hacerlo visible', async () => {
    renderConDatos(
      <div data-testid="marco-exterior" style={{ overflow: 'hidden', height: '700px' }}>
        <div data-testid="panel-scroll" style={{ overflowY: 'auto', height: '600px' }}>
          <ReportePlanificacion ejecucionId="S5D-001" />
        </div>
      </div>,
      datosRubrica(),
    );

    const botonGantt = await screen.findByRole('button', { name: 'B-02' });
    const marco = screen.getByTestId('marco-exterior');
    const panel = screen.getByTestId('panel-scroll');
    const tarjetaUltima = document.getElementById('unidad-B-02')!;

    Object.defineProperty(panel, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(panel, 'clientHeight', { value: 600, configurable: true });
    Object.defineProperty(marco, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(marco, 'clientHeight', { value: 700, configurable: true });

    panel.getBoundingClientRect = () => ({ top: 100, bottom: 700, left: 0, right: 1000, width: 1000, height: 600, x: 0, y: 100, toJSON: () => {} });
    tarjetaUltima.getBoundingClientRect = () => ({ top: 720, bottom: 930, left: 0, right: 1000, width: 1000, height: 210, x: 0, y: 720, toJSON: () => {} });

    const scrollPanel = vi.fn();
    const scrollMarco = vi.fn();
    const scrollIntoViewMock = vi.fn();
    panel.scrollBy = scrollPanel;
    marco.scrollBy = scrollMarco;
    tarjetaUltima.scrollIntoView = scrollIntoViewMock;

    vi.useFakeTimers();
    fireEvent.click(botonGantt);
    act(() => {
      vi.advanceTimersByTime(10);
    });

    expect(scrollPanel).toHaveBeenCalledWith(expect.objectContaining({ top: 246 }));
    expect(scrollMarco).not.toHaveBeenCalled();
    expect(scrollIntoViewMock).not.toHaveBeenCalled();
  });
});
