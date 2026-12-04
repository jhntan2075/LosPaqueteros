// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clienteApi } from '../../services/clienteApi';
import type { RegistroPedidosArchivoApi } from '../../types/api';
import { DialogoSubirPedidos } from './DialogoSubirPedidos';

const registrados: RegistroPedidosArchivoApi = {
  registrados: 2,
  codigos: ['P-00101', 'P-00102'],
  replanifico: true,
  tiempoComputoMs: 850,
  unidadesDespachadas: 5,
  errores: [],
  lineasInvalidas: [],
};

function montar() {
  const onRegistrados = vi.fn();
  render(<DialogoSubirPedidos onCerrar={vi.fn()} onRegistrados={onRegistrados} />);
  return { onRegistrados };
}

const elegirArchivo = () =>
  fireEvent.change(screen.getByLabelText('Archivo de pedidos (.txt)'), {
    target: { files: [new File(['01d00h24m:1,47,c-101,70,4'], 'ronda2.txt', { type: 'text/plain' })] },
  });
const botonRegistrar = () => screen.getByRole('button', { name: 'Registrar pedidos' }) as HTMLButtonElement;

describe('DialogoSubirPedidos', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('sube el archivo elegido y entrega el resultado', async () => {
    const subir = vi.spyOn(clienteApi, 'subirPedidosDiaADia').mockResolvedValue(registrados);
    const { onRegistrados } = montar();

    expect(botonRegistrar().disabled).toBe(true);
    elegirArchivo();
    fireEvent.click(botonRegistrar());

    await waitFor(() => expect(onRegistrados).toHaveBeenCalledWith(registrados));
    expect(subir.mock.calls[0][0].name).toBe('ronda2.txt');
  });

  it('con líneas inválidas muestra los errores y no cierra', async () => {
    vi.spyOn(clienteApi, 'subirPedidosDiaADia').mockResolvedValue({
      ...registrados,
      registrados: 0,
      codigos: [],
      errores: ['Linea 3: destino fuera de la malla (99,47)'],
      lineasInvalidas: [3],
    });
    const { onRegistrados } = montar();

    elegirArchivo();
    fireEvent.click(botonRegistrar());

    expect(await screen.findByText('Linea 3: destino fuera de la malla (99,47)')).toBeTruthy();
    expect(onRegistrados).not.toHaveBeenCalled();
    expect(botonRegistrar().disabled).toBe(false);
  });
});
