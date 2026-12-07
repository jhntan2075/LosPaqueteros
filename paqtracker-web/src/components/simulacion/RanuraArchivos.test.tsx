// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../../services/clienteApi';
import type { EjecucionApi } from '../../types/api';
import { ConfiguracionEscenario } from './ConfiguracionEscenario';

// La subida de archivos de la simulación vista desde el formulario: una fila por archivo con su estado, arrastrar y
// soltar, carpeta, quitar/reintentar uno solo y "Ejecutar" bloqueado solo mientras haya archivos sin terminar.

const ejecucion = { id: 'sim-1', estado: 'CONFIGURADA' } as EjecucionApi;

beforeEach(() => {
  vi.spyOn(clienteApi, 'crearEjecucion').mockResolvedValue(ejecucion);
  vi.spyOn(clienteApi, 'iniciar').mockResolvedValue(ejecucion);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ok = (mes: string, registros = 10) => ({ mes, registrosValidos: registros, lineasInvalidas: [], errores: [], guardado: true, lote: 'corrida-abc' });
const ventas = (mes: string) => new File(['x'], `ventas.${mes}.txt`);
const campoPedidos = () => screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)');
const botonEjecutar = () => screen.getByRole('button', { name: 'Ejecutar simulación' }) as HTMLButtonElement;
const conFecha = () => fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });

describe('Subida de archivos · una fila por archivo', () => {
  it('muestra el avance y el estado de cada archivo mientras suben', async () => {
    let terminar: (valor: ReturnType<typeof ok>) => void = () => {};
    vi.spyOn(clienteApi, 'subirVentas').mockImplementation(
      (_a, mes) => new Promise((resolver) => (terminar = (v) => resolver(v as never))).then(() => ok(mes)) as never,
    );
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(campoPedidos(), { target: { files: [ventas('202603'), ventas('202604')] } });

    expect(await screen.findByText(/0 de 2 listos · 2 por terminar/)).toBeTruthy();
    expect(screen.getByText('Guardando…')).toBeTruthy();
    expect(screen.getByText('En cola')).toBeTruthy();
    terminar(ok('202603'));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 de 2 listo · 1 por terminar'));
  });

  it('un archivo con error muestra su motivo y los demás siguen: el resumen cuenta el error', async () => {
    vi.spyOn(clienteApi, 'subirVentas')
      .mockResolvedValueOnce({ mes: '202603', registrosValidos: 1, lineasInvalidas: [2, 7], errores: [], guardado: false, lote: null } as never)
      .mockImplementation(async (_a, mes) => ok(mes) as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(campoPedidos(), { target: { files: ['202603', '202604', '202605'].map(ventas) } });

    expect(await screen.findByText(/2 líneas no respetan el formato \(líneas 2, 7\)/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/2 de 3 listos · 1 con error/).length).toBeGreaterThan(0));
  });

  it('"Ejecutar" queda bloqueado mientras haya archivos sin terminar o con error, y se libera al quitar el fallido', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockResolvedValue({ mes: '202603', registrosValidos: 1, lineasInvalidas: [2, 7], errores: [], guardado: false, lote: null } as never);
    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    conFecha();
    expect(botonEjecutar().disabled).toBe(false);

    fireEvent.change(campoPedidos(), { target: { files: [ventas('202603')] } });
    await screen.findByText(/no respetan el formato/);
    expect(botonEjecutar().disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Quitar ventas.202603.txt' }));
    await waitFor(() => expect(screen.queryByText(/no respetan el formato/)).toBeNull());
    expect(botonEjecutar().disabled).toBe(false);
    expect(quitar).not.toHaveBeenCalled(); // nunca llegó a guardarse: no hay nada que borrar en el servidor
  });
});

describe('Subida de archivos · arrastrar, carpeta y quitar', () => {
  it('soltar archivos sobre la zona los agrega y descarta los que no son de ese tipo, avisándolo', async () => {
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const zona = campoPedidos().parentElement as HTMLElement;

    fireEvent.drop(zona, { dataTransfer: { files: [ventas('202603'), new File(['x'], 'bloqueo.202603.txt'), new File(['x'], 'notas.pdf')] } });

    expect(await screen.findByText(/Se ignoraron 2 archivos que no son de pedidos/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/1 de 1 listo\b/)).toBeTruthy());
    expect(subir).toHaveBeenCalledTimes(1);
  });

  it('elegir una carpeta toma solo los archivos del tipo y avisa de los demás', async () => {
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(screen.getByLabelText('Carpeta de pedidos'), {
      target: { files: [ventas('202603'), ventas('202604'), new File(['x'], 'bloqueo.202603.txt')] },
    });

    expect(await screen.findByText(/Se ignoró 1 archivo que no es de pedidos/)).toBeTruthy();
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(2));
  });

  it('quita un archivo ya guardado pidiéndolo al servidor, y "Quitar todos" aparece con dos o más', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(campoPedidos(), { target: { files: [ventas('202603'), ventas('202604')] } });
    await screen.findByText(/Guardado para esta simulación \(meses 202603, 202604\)/);
    expect(screen.getByRole('button', { name: 'Quitar todos' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar ventas.202604.txt' }));

    await waitFor(() => expect(quitar).toHaveBeenCalledWith('pedidos', 'corrida-abc', '202604'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Quitar ventas.202604.txt' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Quitar todos' })).toBeNull();
    expect(screen.getByText(/Guardado para esta simulación \(mes 202603\)/)).toBeTruthy();
  });

  it('un error de red se puede reintentar sin volver a elegir el archivo', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(async (_a, mes) => ok(mes) as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(campoPedidos(), { target: { files: [ventas('202603')] } });
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    fireEvent.click(reintentar);

    expect(await screen.findByText(/Guardado para esta simulación \(mes 202603\)/)).toBeTruthy();
    expect(subir).toHaveBeenCalledTimes(2);
  });

  it('el resumen se anuncia como estado para lectores de pantalla', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.change(campoPedidos(), { target: { files: [ventas('202603')] } });

    const estado = await screen.findByText(/1 de 1 listo\b/);
    expect(within(estado.parentElement as HTMLElement).getByRole('status')).toBe(estado);
  });
});
