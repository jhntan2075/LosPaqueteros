// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextoDatosOperacion } from '../../hooks/useDatosOperacion';
import { clienteApi } from '../../services/clienteApi';
import { datosOperacion } from '../../test/fabricas';
import type { RegistroBloqueosApi } from '../../types/api';
import { DialogoRegistrarBloqueo } from './DialogoRegistrarBloqueo';

const registrado: RegistroBloqueosApi = { registrados: 1, replanifico: true, rutasRecalculadas: 2, errores: [], lineasInvalidas: [] };

function montar() {
  const onCerrar = vi.fn();
  const onRegistrado = vi.fn();
  render(
    <ContextoDatosOperacion.Provider value={datosOperacion({})}>
      <DialogoRegistrarBloqueo onCerrar={onCerrar} onRegistrado={onRegistrado} />
    </ContextoDatosOperacion.Provider>,
  );
  return { onCerrar, onRegistrado };
}

const botonRegistrar = () => screen.getByRole('button', { name: 'Registrar bloqueo' });

describe('DialogoRegistrarBloqueo', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('a mano: envía los vértices y la vigencia y avisa del resultado', async () => {
    const registrar = vi.spyOn(clienteApi, 'registrarBloqueo').mockResolvedValue(registrado);
    const { onRegistrado } = montar();

    expect((botonRegistrar() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('23,17,28,17'), { target: { value: '23,17,28,17' } });
    fireEvent.click(botonRegistrar());

    await waitFor(() => expect(onRegistrado).toHaveBeenCalledWith(registrado));
    const enviado = registrar.mock.calls[0][0];
    expect(enviado.puntos).toEqual([
      { x: 23, y: 17 },
      { x: 28, y: 17 },
    ]);
    expect(enviado.finMs).toBeGreaterThan(enviado.inicioMs);
  });

  it('a mano: un tramo diagonal no deja registrar', () => {
    montar();

    fireEvent.change(screen.getByPlaceholderText('23,17,28,17'), { target: { value: '1,1,5,5' } });

    expect(screen.getByText(/es diagonal/)).toBeTruthy();
    expect((botonRegistrar() as HTMLButtonElement).disabled).toBe(true);
  });

  it('desde archivo: con líneas inválidas muestra los errores y no cierra', async () => {
    vi.spyOn(clienteApi, 'subirBloqueosDiaADia').mockResolvedValue({
      registrados: 0,
      replanifico: false,
      rutasRecalculadas: 0,
      errores: ['Linea 2: segmento diagonal'],
      lineasInvalidas: [2],
    });
    const { onRegistrado } = montar();

    fireEvent.click(screen.getByRole('tab', { name: 'Desde archivo' }));
    const archivo = new File(['01d01h10m-31d23h40m:1,1,5,5'], 'bloqueo.202612.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Archivo de bloqueos (.txt)'), { target: { files: [archivo] } });
    fireEvent.click(botonRegistrar());

    expect(await screen.findByText('Linea 2: segmento diagonal')).toBeTruthy();
    expect(onRegistrado).not.toHaveBeenCalled();
  });
});
