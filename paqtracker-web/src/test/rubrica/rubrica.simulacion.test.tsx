// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfiguracionEscenario } from '../../components/simulacion/ConfiguracionEscenario';
import { InformeCorrida } from '../../components/simulacion/InformeCorrida';
import { clienteApi } from '../../services/clienteApi';
import type { EjecucionApi } from '../../types/api';
import { datosRubrica } from './escenario';
import { renderConDatos } from './montaje';

// Rúbrica c.1inf54.26-2 · criterio 1 de la segunda tabla (fecha y hora de inicio), criterios generales
// de carga por GUI (11 pedidos, 13 flota) y de parámetros del planificador (6 Ta, 7 Sa, 8 Sc), y
// "OTROS" 79 (reporte final). Las brechas van con `it.fails` (ver rubrica.mapa.test.tsx).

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
  vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue([]);
  vi.spyOn(clienteApi, 'crearEjecucion').mockResolvedValue({ ...ejecucion, estado: 'CONFIGURADA' });
  vi.spyOn(clienteApi, 'iniciar').mockResolvedValue(ejecucion);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const botonEjecutar = () => screen.getByRole('button', { name: 'Ejecutar simulación' }) as HTMLButtonElement;

describe('Rúbrica · inicio de la simulación semanal', () => {
  it('C1 · pide la fecha de inicio y no deja ejecutar sin ella', async () => {
    const onAbrir = vi.fn();
    render(<ConfiguracionEscenario onAbrir={onAbrir} />);
    expect(botonEjecutar().disabled).toBe(true);
    expect(screen.getByText(/Define la fecha de inicio/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    expect(botonEjecutar().disabled).toBe(false);
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(onAbrir).toHaveBeenCalledWith(ejecucion));
    expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ tipoEscenario: 'SIMULACION_PERIODO', fechaInicio: '2026-03-03', dias: 5 }));
  });

  it('C1 · pide también la hora de inicio y la envía al crear la simulación', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    expect((screen.getByLabelText(/Hora de inicio/) as HTMLInputElement).value).toBe('00:00');
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.change(screen.getByLabelText(/Hora de inicio/), { target: { value: '08:30' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() =>
      expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ fechaInicio: '2026-03-03', horaInicio: '08:30' })),
    );
  });
});

describe('Rúbrica · carga de datos por GUI', () => {
  it('G11 · los pedidos (ventas.AAAAMM.txt) se suben desde la interfaz y el servidor los valida', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockResolvedValue({ mes: '202603', registrosValidos: 1234, lineasInvalidas: [], guardado: true, lote: 'corrida-abc' } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const archivo = new File(['01d00h05m:10,20,c001,3,24\n'], 'ventas.202603.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [archivo] } });

    await waitFor(() => expect(subir).toHaveBeenCalledWith(archivo, '202603'));
    expect(await screen.findByText(/Guardado para esta simulación \(mes 202603\)/)).toBeTruthy();
    expect(screen.getByText(/1 234 pedidos · 202603/)).toBeTruthy();
  });

  it('G11 · el archivo de pedidos subido se usa solo en la corrida que se crea con él', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockResolvedValue({
      mes: '202603',
      registrosValidos: 2,
      lineasInvalidas: [],
      guardado: true,
      lote: 'corrida-abc',
    } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['x'], 'ventas.202603.txt')] } });
    await screen.findByText(/Guardado para esta simulación/);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() =>
      expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ lotePedidos: 'corrida-abc' })),
    );
  });

  it('G11 · el archivo de bloqueos subido queda en la base y se envía su lote a la corrida', async () => {
    vi.spyOn(clienteApi, 'subirBloqueos').mockResolvedValue({
      mes: '202603',
      registrosValidos: 3,
      lineasInvalidas: [],
      guardado: true,
      lote: 'bloqueos-xyz',
    } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Bloqueos (bloqueo.AAMM.txt)'), { target: { files: [new File(['x'], 'bloqueo.2603.txt')] } });
    await screen.findByText(/Guardado para esta simulación/);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() =>
      expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ loteBloqueos: 'bloqueos-xyz' })),
    );
  });

  it('G11 · varios archivos de pedidos se suben al mismo lote, uno por mes, y la corrida recibe ese lote', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockResolvedValueOnce({ mes: '202603', registrosValidos: 10, lineasInvalidas: [], guardado: true, lote: 'corrida-abc' } as never)
      .mockResolvedValueOnce({ mes: '202604', registrosValidos: 20, lineasInvalidas: [], guardado: true, lote: 'corrida-abc' } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const abril = new File(['x'], 'ventas.202604.txt');
    const marzo = new File(['x'], 'ventas.202603.txt');
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [abril, marzo] } });

    expect(await screen.findByText(/Guardado para esta simulación \(meses 202603, 202604\)/)).toBeTruthy();
    expect(subir).toHaveBeenNthCalledWith(1, marzo, '202603');
    expect(subir).toHaveBeenNthCalledWith(2, abril, '202604', 'corrida-abc');
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-29' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() =>
      expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ lotePedidos: 'corrida-abc' })),
    );
  });

  it('G11 · un mes que ya se subió para la simulación se rechaza sin llamar al servidor', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockResolvedValue({ mes: '202603', registrosValidos: 10, lineasInvalidas: [], guardado: true, lote: 'corrida-abc' } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['x'], 'ventas.202603.txt')] } });
    await screen.findByText(/Guardado para esta simulación/);

    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['y'], 'ventas.202603.txt')] } });

    expect(await screen.findByText(/Ya hay un archivo de pedidos del mes 202603/)).toBeTruthy();
    expect(subir).toHaveBeenCalledTimes(1);
  });

  it('G11 · quitar los archivos permite empezar otro lote', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockResolvedValue({ mes: '202603', registrosValidos: 10, lineasInvalidas: [], guardado: true, lote: 'corrida-abc' } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['x'], 'ventas.202603.txt')] } });
    await screen.findByText(/Guardado para esta simulación/);

    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar ventas.202603.txt' }));
    await waitFor(() => expect(quitar).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Quitar ventas.202603.txt' })).toBeNull());
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['y'], 'ventas.202603.txt')] } });

    await waitFor(() => expect(subir).toHaveBeenCalledTimes(2));
    expect(subir).toHaveBeenLastCalledWith(expect.any(File), '202603');
  });

  it('G11 · sin archivo subido la corrida no envía lote: no hay datos precargados', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(vi.mocked(clienteApi.crearEjecucion).mock.calls[0][0].lotePedidos).toBeUndefined();
  });

  it('G11 · un archivo de pedidos con líneas inválidas se informa y no se guarda', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockResolvedValue({ mes: '202603', registrosValidos: 1, lineasInvalidas: [2, 7], guardado: false } as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)'), { target: { files: [new File(['x'], 'ventas.202603.txt')] } });
    expect(await screen.findByText(/2 líneas no respetan el formato \(líneas 2, 7\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    expect(botonEjecutar().disabled).toBe(true);
  });

  it('G13 · la flota se configura desde la interfaz y se envía al crear la simulación', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.change(screen.getByLabelText('Autos'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Motos'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Bicicletas'), { target: { value: '2' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() =>
      expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ flota: { autos: 4, motos: 6, bicicletas: 2 } })),
    );
  });

  it('G13 · la flota no tiene tope por tipo y se envía tal cual', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    fireEvent.change(screen.getByLabelText('Autos'), { target: { value: '120' } });
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ flota: expect.objectContaining({ autos: 120 }) })));
  });

  it('G13 · la cantidad no se muestra con ceros a la izquierda (0 → 1 se ve "1", no "01")', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const autos = screen.getByLabelText('Autos') as HTMLInputElement;
    fireEvent.change(autos, { target: { value: '0' } });
    fireEvent.change(autos, { target: { value: '01' } });
    expect(autos.value).toBe('1');
    fireEvent.change(autos, { target: { value: '025' } });
    expect(autos.value).toBe('25');
  });

  it('G13 · una flota sin unidades no se acepta', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    for (const tipo of ['Autos', 'Motos', 'Bicicletas']) fireEvent.change(screen.getByLabelText(tipo), { target: { value: '0' } });
    expect(botonEjecutar().disabled).toBe(true);
    expect(screen.getByText(/una flota de al menos 1 unidad/)).toBeTruthy();
  });

  it('la velocidad se elige antes de iniciar entre opciones fijas y se envía al crear la simulación', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
    expect(screen.getByText(/tardan unos 40 min reales/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '×1440' }));
    expect(screen.getByText(/tardan unos 5 min reales/)).toBeTruthy();
    fireEvent.click(botonEjecutar());
    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalledWith(expect.objectContaining({ factorAceleracion: 1440 })));
  });
});

describe('Rúbrica · reporte final de la corrida', () => {
  const montarInforme = (estado: 'COMPLETADA' | 'COLAPSO' = 'COMPLETADA') =>
    renderConDatos(<InformeCorrida ejecucion={ejecucion} estado={estado} onVolverACorrida={() => {}} onNuevaCorrida={() => {}} />, datosRubrica());
  const fila = (tarjeta: string, etiqueta: string) =>
    within(screen.getByRole('heading', { name: tarjeta }).parentElement!).getByText(etiqueta).parentElement!.textContent;

  it('C79 · presenta el reporte final con resultado, indicadores y parámetros de la corrida', () => {
    montarInforme();
    expect(screen.getByRole('heading', { name: 'Informe de la corrida' })).toBeTruthy();
    expect(fila('Indicadores', 'Pedidos')).toContain('4');
    expect(fila('Indicadores', 'Entregados')).toContain('1');
    expect(fila('Indicadores', 'Cumplimiento en plazo')).toContain('100,0 %');
    expect(fila('Indicadores', 'Distancia recorrida')).toContain('321 km');
    expect(fila('Resultado', 'Planificaciones')).toContain('12');
    // El algoritmo es un detalle interno: el informe no lo muestra.
    expect(within(screen.getByRole('heading', { name: 'Parámetros de la corrida' }).parentElement!).queryByText('Algoritmo')).toBeNull();
  });

  it('C79 · en el escenario de colapso el reporte marca el instante del colapso', () => {
    montarInforme('COLAPSO');
    expect(screen.getByText('Instante del colapso')).toBeTruthy();
  });

  it('G6 / G7 / G8 · el reporte informa Ta (última planificación), Sa (salto del algoritmo) y Sc (salto del consumo)', () => {
    montarInforme();
    expect(fila('Resultado', 'Tiempo de la última planificación')).toContain('850 ms');
    expect(fila('Parámetros de la corrida', 'Planifica cada')).toContain('30 min simulados');
    expect(fila('Parámetros de la corrida', 'Actualiza la vista cada')).toContain('1 s reales');
    expect(fila('Parámetros de la corrida', 'Factor de aceleración (k)')).toContain('×180');
  });
});
