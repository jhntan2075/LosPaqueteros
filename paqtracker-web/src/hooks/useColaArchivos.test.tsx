// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, clienteApi } from '../services/clienteApi';
import { MAX_SIMULTANEAS, useColaArchivos } from './useColaArchivos';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const archivo = (mes: string) => new File(['x'], `ventas.${mes}.txt`);
const ok = (mes: string, registros = 10, lote = 'corrida-abc') => ({ mes, registrosValidos: registros, lineasInvalidas: [], errores: [], guardado: true, lote });
const meses = (n: number) => Array.from({ length: n }, (_, i) => `2026${String(i + 1).padStart(2, '0')}`);
const pausa = () => {
  let resolver: (valor: ReturnType<typeof ok>) => void = () => {};
  const promesa = new Promise<ReturnType<typeof ok>>((r) => (resolver = r));
  return { promesa, resolver };
};

describe('useColaArchivos', () => {
  it('el primer archivo va solo y crea el lote; los demás se agregan a ese lote', async () => {
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    const { result } = renderHook(() => useColaArchivos('pedidos'));

    act(() => result.current.agregar(['202604', '202603'].map(archivo), null));

    await waitFor(() => expect(result.current.resumen.listos).toBe(2));
    expect(subir).toHaveBeenNthCalledWith(1, expect.objectContaining({ name: 'ventas.202603.txt' }), '202603');
    expect(subir).toHaveBeenNthCalledWith(2, expect.objectContaining({ name: 'ventas.202604.txt' }), '202604', 'corrida-abc');
  });

  it('con el lote creado suben hasta tres a la vez, y mientras el primero no termina, nadie más', async () => {
    const espera = meses(6).map(() => pausa());
    let n = 0;
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(() => espera[n++].promesa as never);
    const { result } = renderHook(() => useColaArchivos('pedidos'));

    act(() => result.current.agregar(meses(6).map(archivo), null));
    expect(subir).toHaveBeenCalledTimes(1);
    expect(result.current.items.filter((i) => i.estado === 'subiendo')).toHaveLength(1);

    await act(async () => espera[0].resolver(ok('202601')));
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(1 + MAX_SIMULTANEAS));
    expect(result.current.items.filter((i) => i.estado === 'subiendo')).toHaveLength(MAX_SIMULTANEAS);

    await act(async () => espera[1].resolver(ok('202602')));
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(2 + MAX_SIMULTANEAS));
  });

  it('un archivo rechazado no frena a los demás y el siguiente pasa a crear el lote', async () => {
    const subir = vi
      .spyOn(clienteApi, 'subirVentas')
      .mockResolvedValueOnce({ mes: '202603', registrosValidos: 1, lineasInvalidas: [2, 7], errores: [], guardado: false, lote: null } as never)
      .mockImplementation(async (_a, mes) => ok(mes) as never);
    const { result } = renderHook(() => useColaArchivos('pedidos'));

    act(() => result.current.agregar(['202603', '202604', '202605'].map(archivo), null));

    await waitFor(() => expect(result.current.resumen).toMatchObject({ listos: 2, errores: 1, pendientes: 0 }));
    expect(result.current.items[0].motivo).toMatch(/2 líneas no respetan el formato \(líneas 2, 7\)/);
    expect(subir).toHaveBeenNthCalledWith(2, expect.objectContaining({ name: 'ventas.202604.txt' }), '202604');
  });

  it('un fallo de red deja el archivo con error y reintentar lo vuelve a enviar', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockRejectedValueOnce(new ErrorDeApi(0, 'sin red')).mockResolvedValue(ok('202603') as never);
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar([archivo('202603')], null));
    await waitFor(() => expect(result.current.items[0].estado).toBe('error'));
    expect(result.current.items[0].reintentable).toBe(true);

    act(() => result.current.reintentar(result.current.items[0].id));

    await waitFor(() => expect(result.current.items[0].estado).toBe('listo'));
  });

  it('quitar un archivo listo lo saca del servidor y libera su mes', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar(['202603', '202604'].map(archivo), null));
    await waitFor(() => expect(result.current.resumen.listos).toBe(2));

    act(() => result.current.quitar(result.current.items[0].id));
    expect(result.current.items[0].quitando).toBe(true);
    expect(result.current.hayEnCurso).toBe(true);
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    expect(quitar).toHaveBeenCalledWith('pedidos', 'corrida-abc', '202603');
    expect(result.current.hayEnCurso).toBe(false);
  });

  it('quitar el último archivo listo permite empezar otro lote', async () => {
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar([archivo('202603')], null));
    await waitFor(() => expect(result.current.resumen.listos).toBe(1));
    act(() => result.current.quitar(result.current.items[0].id));
    await waitFor(() => expect(result.current.items).toHaveLength(0));

    act(() => result.current.agregar([archivo('202603')], null));

    await waitFor(() => expect(result.current.resumen.listos).toBe(1));
    expect(subir).toHaveBeenLastCalledWith(expect.any(File), '202603');
  });

  it('si no se pudo quitar del servidor, el archivo sigue en la lista y se avisa', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockResolvedValue(ok('202603') as never);
    vi.spyOn(clienteApi, 'quitarMes').mockRejectedValue(new ErrorDeApi(0, 'sin red'));
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar([archivo('202603')], null));
    await waitFor(() => expect(result.current.resumen.listos).toBe(1));

    act(() => result.current.quitar(result.current.items[0].id));

    await waitFor(() => expect(result.current.errorAlQuitar).toMatch(/No se pudo quitar "ventas.202603.txt"/));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.items[0].quitando).toBe(false);
  });

  it('quitar uno que está subiendo lo saca de la lista y, si el servidor lo guardó, lo borra de su lote', async () => {
    const espera = pausa();
    vi.spyOn(clienteApi, 'subirVentas').mockReturnValue(espera.promesa as never);
    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar([archivo('202603')], null));

    act(() => result.current.quitar(result.current.items[0].id));
    expect(result.current.items).toHaveLength(0);
    await act(async () => espera.resolver(ok('202603')));

    await waitFor(() => expect(quitar).toHaveBeenCalledWith('pedidos', 'corrida-abc', '202603'));
    expect(result.current.items).toHaveLength(0);
  });

  it('no envía dos veces el mismo mes y deja el repetido con error', async () => {
    const subir = vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    const { result } = renderHook(() => useColaArchivos('pedidos'));

    act(() => result.current.agregar([archivo('202603'), new File(['y'], 'otra.202603.txt')], null));

    await waitFor(() => expect(result.current.resumen.pendientes).toBe(0));
    expect(subir).toHaveBeenCalledTimes(1);
    expect(result.current.items.map((i) => i.estado).sort()).toEqual(['error', 'listo']);
  });

  it('quitar todos vacía la cola sin llamar al servidor por cada archivo', async () => {
    vi.spyOn(clienteApi, 'subirVentas').mockImplementation(async (_a, mes) => ok(mes) as never);
    const quitar = vi.spyOn(clienteApi, 'quitarMes').mockResolvedValue(undefined);
    const { result } = renderHook(() => useColaArchivos('pedidos'));
    act(() => result.current.agregar(['202603', '202604'].map(archivo), null));
    await waitFor(() => expect(result.current.resumen.listos).toBe(2));

    act(() => result.current.quitarTodos());

    expect(result.current.items).toHaveLength(0);
    expect(quitar).not.toHaveBeenCalled();
  });
});
