// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useNavegacionPanel } from './useNavegacionPanel';

describe('useNavegacionPanel', () => {
  it('pestanaInicial es la pestaña activa cuando el panel está cerrado', () => {
    const { result } = renderHook(() =>
      useNavegacionPanel({ pestana: null, abrirPestana: vi.fn(), cerrarPanel: vi.fn(), pestanaInicial: 'flota' }),
    );
    expect(result.current.pestanaActiva).toBe('flota');
  });

  it('limpiar con un detalle abierto lo cierra, quita la marca y vuelve a la última pestaña', () => {
    const abrirPestana = vi.fn();
    const { result } = renderHook(() =>
      useNavegacionPanel({ pestana: null, abrirPestana, cerrarPanel: vi.fn(), pestanaInicial: 'flota' }),
    );
    act(() => result.current.seleccionar({ tipo: 'vehiculo', codigo: 'A-01' }));
    expect(result.current.detalle).not.toBeNull();
    act(() => result.current.limpiar());
    expect(result.current.detalle).toBeNull();
    expect(result.current.resaltado).toBeNull();
    expect(abrirPestana).toHaveBeenCalledWith('flota');
  });

  it('limpiar sin detalle solo quita la marca', () => {
    const abrirPestana = vi.fn();
    const { result } = renderHook(() => useNavegacionPanel({ pestana: 'flota', abrirPestana, cerrarPanel: vi.fn() }));
    act(() => result.current.resaltar({ tipo: 'vehiculo', codigo: 'A-01' }));
    expect(result.current.resaltado).not.toBeNull();
    act(() => result.current.limpiar());
    expect(result.current.resaltado).toBeNull();
    expect(abrirPestana).not.toHaveBeenCalled();
  });

  it('quitarSeleccion de un detalle abierto con el panel cerrado vuelve a cerrar el panel', () => {
    const abrirPestana = vi.fn();
    const cerrarPanel = vi.fn();
    const { result } = renderHook(() => useNavegacionPanel({ pestana: null, abrirPestana, cerrarPanel }));
    act(() => result.current.elegirEnMapa({ tipo: 'vehiculo', codigo: 'A-01' }));
    expect(result.current.panelAbierto).toBe(true);
    act(() => result.current.quitarSeleccion());
    expect(result.current.detalle).toBeNull();
    expect(result.current.seleccionMapa).toBeNull();
    expect(result.current.panelAbierto).toBe(false);
    expect(cerrarPanel).toHaveBeenCalled();
    expect(abrirPestana).not.toHaveBeenCalled();
  });

  it('quitarSeleccion de un detalle abierto sobre una pestaña vuelve a esa pestaña', () => {
    const abrirPestana = vi.fn();
    const cerrarPanel = vi.fn();
    const { result } = renderHook(() => useNavegacionPanel({ pestana: 'pedidos', abrirPestana, cerrarPanel }));
    act(() => result.current.elegirEnMapa({ tipo: 'vehiculo', codigo: 'A-01' }));
    act(() => result.current.quitarSeleccion());
    expect(result.current.detalle).toBeNull();
    expect(result.current.seleccionMapa).toBeNull();
    expect(abrirPestana).toHaveBeenCalledWith('pedidos');
    expect(cerrarPanel).not.toHaveBeenCalled();
  });
});
