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
    // Los semáforos salen como barras en su propia sección, fuera de Parámetros de la corrida.
    expect(document.querySelectorAll('[data-barra-rangos]').length).toBeGreaterThan(0);
    expect(screen.queryByText('Semáforo de tiempo restante')).toBeNull();
    expect(screen.getByText('justo < 40 % · urgente < 15 %')).toBeTruthy();
    expect(screen.getByText('sim-1')).toBeTruthy();
    const parametros = screen.getByRole('heading', { name: 'Parámetros de la corrida' }).parentElement!;
    expect(within(parametros).queryByText('justo < 40 % · urgente < 15 %')).toBeNull();
    expect(within(parametros).getByText(/10 autos · 15 motos · 12 bicis/)).toBeTruthy();
  });

  it('muestra métricas operativas, uso de flota y almacenes al cierre cuando el informe del backend responde', async () => {
    vi.spyOn(clienteApi, 'informe').mockResolvedValue({
      id: 'sim-1',
      nombre: 'Simulación 5 días',
      tipoEscenario: 'SIMULACION_PERIODO',
      estado: 'FINALIZADA',
      algoritmo: 'GA',
      fechaInicio: '2026-03-03',
      horaInicio: '00:00:00',
      dias: 5,
      factorAceleracion: 180,
      historica: false,
      flota: { autos: 10, motos: 15, bicicletas: 12 },
      parametros: null,
      rangosSemaforo: null,
      metricas: {
        entregas: 1,
        incumplimientos: 0,
        entregasTarde: 0,
        distanciaKm: 321,
        costoTotal: 1450,
        productosEntregados: 18,
        productosFueraPlazo: 0,
        retrasoTotalMin: 0,
        retrasoPonderado: 0,
        replanificaciones: 12,
        tiempoComputoMaxMs: 90,
        tiempoComputoTotalMs: 420,
        planificacionesMedidas: 12,
        picoUnidades: 9,
        usoAutos: 4,
        usoMotos: 6,
        usoBicicletas: 3,
        averiasAtendidas: 1,
        tiempoPromedioEntregaMin: 75,
        unidadesAveriadas: 0,
      },
      tiempoComputoPromedioMs: 35,
      tiempoComputoUltimoMs: 26,
      colapso: null,
      almacenes: [
        { codigo: 'ALM-C', nombre: 'Almacén Central', stock: null, capacidad: null, ilimitado: true, nivel: 'VERDE' },
        { codigo: 'ALM-1', nombre: 'Intermedio Norte', stock: 120, capacidad: 200, ilimitado: false, nivel: 'VERDE' },
      ],
      pedidosTardios: [],
      plan: null,
      origenDatos: 'SISTEMA',
      semilla: 42,
      relojAlcanzado: null,
      creadaEn: '2026-03-03T00:00:00Z',
      finalizadaEn: null,
    });
    montar();
    expect(await screen.findByRole('heading', { name: 'Servicio y uso de flota' })).toBeTruthy();
    expect(screen.getByText('1 h 15 min')).toBeTruthy();
    expect(screen.getByText('9 unidades simultáneas')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Almacenes al cierre' })).toBeTruthy();
    expect(screen.getByText('Almacén Central')).toBeTruthy();
    expect(screen.getByText('Intermedio Norte')).toBeTruthy();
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
