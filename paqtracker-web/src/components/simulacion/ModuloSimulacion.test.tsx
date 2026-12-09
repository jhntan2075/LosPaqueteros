// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RANGOS_POR_DEFECTO, fijarRangos, obtenerRangos } from '../../config/rangosSemaforo';
import { ErrorDeApi, clienteApi } from '../../services/clienteApi';
import * as clienteStomp from '../../services/clienteStomp';
import type { EjecucionApi, RangosSemaforoApi } from '../../types/api';
import { descargarInformePdf } from '../../lib/informePdf';
import { ModuloSimulacion } from './ModuloSimulacion';

// El PDF se arma con jsPDF (pesado y sin lienzo en jsdom): aquí basta con ver qué datos recibe.
vi.mock('../../lib/informePdf', () => ({ descargarInformePdf: vi.fn(async () => {}) }));

// La corrida abierta se refleja en ?ejecucion=<id>: con ese parámetro en la URL (enlace compartido o
// recarga), se busca por id y se abre directamente, sin pasar por la lista; con ?nueva=1 se abre el formulario
// de una simulación nueva y sin parámetros se ve la lista de simulaciones. El límite de esta prueba
// es la búsqueda por id: lo que CorridaSimulacion hace después (estado en vivo por REST/STOMP) no lo
// ejercita ningún test del proyecto, así que no se llega hasta ahí.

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

beforeEach(() => {
  // ListaSimulaciones (lo que se ve sin ?ejecucion ni ?nueva en la URL) pide la lista al montarse.
  vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([]);
  // Si una prueba llega a abrir una corrida, CorridaSimulacion pide su estado en vivo por REST y STOMP:
  // sin mock, intentaría una conexión de red real. Se deja pendiente para siempre (no es lo que se prueba
  // aquí) y sin tópicos reales.
  vi.spyOn(clienteApi, 'estado').mockReturnValue(new Promise(() => {}));
  vi.spyOn(clienteApi, 'eventos').mockReturnValue(new Promise(() => {}));
  vi.spyOn(clienteStomp, 'suscribir').mockReturnValue(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('ModuloSimulacion · abrir por URL', () => {
  it('sin ?ejecucion en la URL, muestra la lista de simulaciones', async () => {
    render(<ModuloSimulacion />);
    expect(await screen.findByRole('heading', { name: 'Simulaciones', level: 1 })).toBeTruthy();
    expect(await screen.findByText('Aún no hay simulaciones')).toBeTruthy();
  });

  it('con ?ejecucion=<id> en la URL, busca esa corrida y, mientras llega, lo dice', () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=sim-1');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockReturnValue(new Promise(() => {})); // nunca resuelve
    render(<ModuloSimulacion />);
    expect(screen.getByText('Abrir simulación')).toBeTruthy();
    expect(screen.getByText('Abriendo…')).toBeTruthy();
  });

  it('con ?ejecucion=<id>, busca esa corrida por su id exacto', () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=sim-1');
    const consultar = vi.spyOn(clienteApi, 'consultarEjecucion').mockReturnValue(new Promise(() => {}));
    render(<ModuloSimulacion />);
    expect(consultar).toHaveBeenCalledWith('sim-1');
  });

  it('cuando la corrida pedida por URL no existe, se informa el error y se puede volver a la lista', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=no-existe');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockRejectedValue(new ErrorDeApi(404, 'No se encontró la ejecución no-existe'));
    render(<ModuloSimulacion />);

    expect(await screen.findByText('No se encontró la ejecución no-existe')).toBeTruthy();
    expect(screen.queryByText('Abriendo…')).toBeNull();

    screen.getByRole('button', { name: 'Ver otras simulaciones' }).click();
    expect(await screen.findByRole('heading', { name: 'Simulaciones', level: 1 })).toBeTruthy();
    // Solo se quita "ejecucion" de la URL: "tab" se queda, porque se sigue viendo Simulación.
    expect(window.location.search).toBe('?tab=simulacion');
  });

  it('al abrir una corrida de la lista, su id queda en la URL sin volver a pedirla', async () => {
    vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([ejecucion]);
    const consultar = vi.spyOn(clienteApi, 'consultarEjecucion');
    render(<ModuloSimulacion />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ver corrida' }));

    expect(window.location.search).toBe('?ejecucion=sim-1');
    // La lista entrega la ejecución completa: no hace falta volver a pedirla por id.
    expect(consultar).not.toHaveBeenCalled();
  });
});

describe('ModuloSimulacion · corridas guardadas', () => {
  const historica: EjecucionApi = {
    ...ejecucion,
    id: 'colapso-viejo',
    nombre: 'Simulación hasta el colapso desde 2026-03-03',
    tipoEscenario: 'COLAPSO_LOGISTICO',
    estado: 'COLAPSADA',
    relojSimulado: '05/03/2026 14:20:00',
    parametros: null,
    historica: true,
    resultado: {
      metricas: {
        entregas: 1520,
        incumplimientos: 1,
        entregasTarde: 1,
        distanciaKm: 18234.4,
        costoTotal: 41200,
        productosEntregados: 4800,
        productosFueraPlazo: 3,
        retrasoTotalMin: 25,
        retrasoPonderado: 75,
        replanificaciones: 130,
        tiempoComputoMaxMs: 950,
        tiempoComputoTotalMs: 52000,
        planificacionesMedidas: 130,
        picoUnidades: 33,
        usoAutos: 210,
        usoMotos: 330,
        usoBicicletas: 120,
        averiasAtendidas: 0,
      },
      tiempoComputoPromedioMs: 400,
      colapso: {
        fecha: '2026-03-05T19:20:00Z',
        causa: 'ENTREGA_TARDIA',
        pedido: 'P-123456',
        unidad: 'M-07',
        horaLimite: '2026-03-05T19:00:00Z',
        llegadaEstimada: '2026-03-05T19:25:00Z',
      },
      origenDatos: 'ARCHIVO',
      semilla: 1,
      relojAlcanzado: '2026-03-05T19:20:00Z',
      creadaEn: '2026-11-10T15:00:00Z',
      finalizadaEn: '2026-11-10T15:40:00Z',
    },
  };

  it('en la lista, una corrida guardada se abre para ver su resultado', async () => {
    vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([historica]);
    render(<ModuloSimulacion />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ver resultado' }));

    expect(await screen.findByText('Corrida guardada: se conserva su resultado, no el mapa.')).toBeTruthy();
    expect(screen.getByText('P-123456')).toBeTruthy();
    expect(screen.getByText('Entrega fuera de plazo')).toBeTruthy();
    expect(screen.getByText('Archivo subido para esta corrida')).toBeTruthy();
    expect(screen.getByText('18 234 km')).toBeTruthy();
  });

  it('una corrida guardada no pide su estado en vivo', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=colapso-viejo');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(historica);
    render(<ModuloSimulacion />);

    expect(await screen.findByText('Corrida guardada: se conserva su resultado, no el mapa.')).toBeTruthy();
    expect(clienteApi.estado).not.toHaveBeenCalled();
    expect(clienteStomp.suscribir).not.toHaveBeenCalled();
  });

  it('se lee como tablero: estado, periodo, cifras, el colapso antes que todo y su PDF', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=colapso-viejo');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(historica);
    vi.spyOn(clienteApi, 'planEstable').mockRejectedValue(new ErrorDeApi(404, 'No existe'));
    render(<ModuloSimulacion />);
    await screen.findByText('Corrida guardada: se conserva su resultado, no el mapa.');

    expect(screen.getByText('Colapsada')).toBeTruthy();
    expect(screen.getByText('Duró 40 min')).toBeTruthy();
    expect(screen.getByText(/^3 mar 2026 → 5 mar 2026$/)).toBeTruthy();
    const region = screen.getByRole('region', { name: 'Indicadores' });
    const cifras = within(region);
    expect(cifras.getByText('99,9 %')).toBeTruthy();
    expect(cifras.getByText('1 520')).toBeTruthy();
    expect(cifras.getByText('4 800 paquetes')).toBeTruthy();
    // Cómo terminó (con los datos del colapso) va antes que las cifras: es lo primero que hay que saber.
    const veredicto = screen.getByRole('region', { name: 'Cómo terminó la corrida' });
    expect(veredicto.textContent).toMatch(/^Colapsó el 5 mar 2026/);
    expect(within(veredicto).getByText('P-123456')).toBeTruthy();
    expect(veredicto.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Sin algoritmo ni semilla.
    expect(screen.queryByText('Semilla')).toBeNull();
    expect(screen.queryByText('Algoritmo')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Exportar informe (PDF)' }));
    await waitFor(() => expect(descargarInformePdf).toHaveBeenCalledTimes(1));
    const datos = vi.mocked(descargarInformePdf).mock.calls[0][0];
    expect(datos.plan).toBeNull();
    expect(datos.estado).toBe('Colapsada');
    expect(datos.kpis.map((k) => k.etiqueta)).toEqual(['Cumplimiento en plazo', 'Entregas', 'Distancia recorrida', 'Tiempo de cómputo']);
  });
});

describe('ModuloSimulacion · lista y formulario', () => {
  it('"Nueva simulación" abre el formulario, lo refleja en la URL y "Simulaciones" vuelve a la lista', async () => {
    render(<ModuloSimulacion />);

    fireEvent.click(await screen.findByRole('button', { name: 'Nueva simulación' }));
    expect(await screen.findByRole('heading', { name: 'Nueva simulación', level: 1 })).toBeTruthy();
    expect(window.location.search).toBe('?nueva=1');

    fireEvent.click(screen.getByRole('button', { name: 'Simulaciones' }));
    expect(await screen.findByRole('heading', { name: 'Simulaciones', level: 1 })).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('con ?nueva=1 en la URL abre directamente el formulario', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&nueva=1');
    render(<ModuloSimulacion />);
    expect(await screen.findByRole('heading', { name: 'Nueva simulación', level: 1 })).toBeTruthy();
  });

  it('una simulación en curso se avisa arriba de la lista y se retoma desde ahí', async () => {
    vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([ejecucion]);
    render(<ModuloSimulacion />);

    fireEvent.click(await screen.findByRole('button', { name: 'Retomar corrida' }));

    expect(window.location.search).toBe('?ejecucion=sim-1');
  });

  it('"Duplicar configuración" abre el formulario con los datos de esa simulación', async () => {
    vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([{ ...ejecucion, flota: { autos: 3, motos: 4, bicicletas: 5 } }]);
    render(<ModuloSimulacion />);

    fireEvent.click(await screen.findByRole('button', { name: /Duplicar la configuración de Simulación 5 días/ }));

    expect(await screen.findByText(/Partes de «Simulación 5 días»/)).toBeTruthy();
    expect((screen.getByLabelText(/Fecha de inicio/) as HTMLInputElement).value).toBe('2026-03-03');
    expect((screen.getByLabelText('Autos') as HTMLInputElement).value).toBe('3');
    expect((screen.getByLabelText('Motos') as HTMLInputElement).value).toBe('4');
    expect((screen.getByLabelText('Bicicletas') as HTMLInputElement).value).toBe('5');
  });
});

describe('ModuloSimulacion · rangos del semáforo de cada simulación', () => {
  const propios: RangosSemaforoApi = {
    holgura: { rojo: 0.1, ambar: 0.3 },
    inventario: { rojo: 0.25, ambar: 0.6 },
    ocupacionUnidad: { vacio: 0.05, ambar: 0.6, rojo: 0.85 },
    ocupacionAlmacen: { vacio: 0.05, ambar: 0.25, rojo: 0.6 },
  };
  const guardada = (rangosSemaforo: RangosSemaforoApi | null): EjecucionApi => ({
    ...ejecucion,
    id: 'periodo-guardado',
    estado: 'FINALIZADA',
    parametros: null,
    historica: true,
    rangosSemaforo,
    resultado: {
      metricas: {
        entregas: 10, incumplimientos: 0, entregasTarde: 0, distanciaKm: 5, costoTotal: 1, productosEntregados: 10, productosFueraPlazo: 0,
        retrasoTotalMin: 0, retrasoPonderado: 0, replanificaciones: 1, tiempoComputoMaxMs: 1, tiempoComputoTotalMs: 1, planificacionesMedidas: 1,
        picoUnidades: 1, usoAutos: 1, usoMotos: 0, usoBicicletas: 0, averiasAtendidas: 0,
      },
      tiempoComputoPromedioMs: 1,
      colapso: null,
      origenDatos: 'ARCHIVO',
      semilla: 1,
      relojAlcanzado: null,
      creadaEn: '2026-11-10T15:00:00Z',
      finalizadaEn: null,
    },
  });

  afterEach(() => fijarRangos(RANGOS_POR_DEFECTO));

  it('mientras se ve una simulación rigen sus rangos y los globales quedan intactos', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=periodo-guardado');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(guardada(propios));
    render(<ModuloSimulacion />);

    expect(await screen.findByText('Semáforos de la corrida')).toBeTruthy();
    expect(obtenerRangos()).toEqual(propios);
    expect(screen.getByText('Tiempo restante')).toBeTruthy();
    // Cada semáforo es una barra de color con su texto completo debajo (la barra sola no basta).
    expect(document.querySelectorAll('[data-barra-rangos]')).toHaveLength(3);
    expect(screen.getByText(/^vacío ≤ .* · rojo < .* · ámbar < .*%$/)).toBeTruthy();
  });

  it('al salir de la simulación vuelven los rangos globales', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=periodo-guardado');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(guardada(propios));
    render(<ModuloSimulacion />);
    await screen.findByText('Semáforos de la corrida');

    fireEvent.click(screen.getByRole('button', { name: 'Ver otras simulaciones' }));

    expect(await screen.findByRole('heading', { name: 'Simulaciones', level: 1 })).toBeTruthy();
    expect(obtenerRangos()).toEqual(RANGOS_POR_DEFECTO);
  });

  it('con la pestaña de Simulación oculta no se aplican, para que Operación siga con los globales', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=periodo-guardado');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(guardada(propios));
    const { rerender } = render(<ModuloSimulacion visible />);
    await screen.findByText('Semáforos de la corrida');
    expect(obtenerRangos()).toEqual(propios);

    rerender(<ModuloSimulacion visible={false} />);
    expect(obtenerRangos()).toEqual(RANGOS_POR_DEFECTO);

    rerender(<ModuloSimulacion visible />);
    expect(obtenerRangos()).toEqual(propios);
  });

  it('una simulación guardada sin rangos usa los globales', async () => {
    window.history.replaceState(null, '', '/?tab=simulacion&ejecucion=periodo-guardado');
    vi.spyOn(clienteApi, 'consultarEjecucion').mockResolvedValue(guardada(null));
    render(<ModuloSimulacion />);

    expect(await screen.findByText('Corrida guardada: se conserva su resultado, no el mapa.')).toBeTruthy();
    expect(screen.queryByText('Semáforos de la corrida')).toBeNull();
    expect(obtenerRangos()).toEqual(RANGOS_POR_DEFECTO);
  });
});
