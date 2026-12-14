// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAvisos } from '../../hooks/useAvisos';
import { ProveedorAvisos } from './Avisos';
import { ColumnaAvisos } from '../operacion/AvisosMapa';
import { Aviso } from '../ui';

const Disparador: React.FC<{ texto: string; alHacer?: () => void; error?: boolean; atajo?: boolean }> = ({ texto, alHacer, error, atajo }) => {
  const avisar = useAvisos();
  return (
    <button
      onClick={() =>
        avisar({ texto, tipo: error ? 'error' : undefined, accion: alHacer ? { etiqueta: 'Ver en bitácora', alHacer, conAtajo: atajo } : undefined })
      }
    >
      mostrar {texto}
    </button>
  );
};

const montar = (alHacer?: () => void, atajo = false) =>
  render(
    <ProveedorAvisos>
      <Disparador texto="uno" alHacer={alHacer} atajo={atajo} />
      <Disparador texto="dos" />
      <Disparador texto="falla" error />
      <input aria-label="campo" />
    </ProveedorAvisos>,
  );

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ProveedorAvisos', () => {
  it('muestra el aviso en una región anunciada a lectores de pantalla', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    expect(screen.getByRole('status').textContent).toContain('uno');
  });

  it('se cierra solo a los 7 segundos', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    act(() => void vi.advanceTimersByTime(6_999));
    expect(screen.getByRole('status').textContent).toContain('uno');
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('un aviso nuevo reemplaza al anterior y reinicia el plazo', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    act(() => void vi.advanceTimersByTime(5_000));
    fireEvent.click(screen.getByText('mostrar dos'));
    const region = screen.getByRole('status');
    expect(region.textContent).toContain('dos');
    expect(region.textContent).not.toContain('uno');
    act(() => void vi.advanceTimersByTime(5_000));
    expect(region.textContent).toContain('dos');
  });

  it('la acción del aviso se ejecuta y lo cierra', () => {
    const alHacer = vi.fn();
    montar(alHacer);
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.click(screen.getByText('Ver en bitácora'));
    expect(alHacer).toHaveBeenCalledOnce();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('el botón cerrar descarta el aviso', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.click(screen.getByLabelText('Cerrar aviso'));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  const snackbar = () => document.querySelector<HTMLElement>('[role="status"] > div, [role="alert"] > div');

  it('con el puntero encima no se cierra y al soltarlo corre el plazo completo', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.mouseEnter(snackbar()!);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status').textContent).toContain('uno');
    fireEvent.mouseLeave(snackbar()!);
    act(() => void vi.advanceTimersByTime(6_999));
    expect(screen.getByRole('status').textContent).toContain('uno');
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('con el foco en la acción tampoco se cierra', () => {
    montar(vi.fn());
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.focus(screen.getByText('Ver en bitácora'));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('status').textContent).toContain('uno');
  });

  it('un aviso con acción dura 12 s, para dar tiempo al «Deshacer»', () => {
    montar(vi.fn());
    fireEvent.click(screen.getByText('mostrar uno'));
    act(() => void vi.advanceTimersByTime(11_999));
    expect(screen.getByRole('status').textContent).toContain('uno');
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('un error va a la región de alertas, no se cierra solo y se cierra con el botón', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar falla'));
    expect(screen.getByRole('alert').textContent).toContain('falla');
    expect(screen.getByRole('status').textContent).toBe('');
    act(() => void vi.advanceTimersByTime(10 * 60_000));
    expect(screen.getByRole('alert').textContent).toContain('falla');
    fireEvent.click(screen.getByLabelText('Cerrar aviso'));
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  it('una confirmación no desplaza a un aviso con acción: espera su turno', () => {
    montar(vi.fn());
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.click(screen.getByText('mostrar dos'));
    const region = screen.getByRole('status');
    expect(region.textContent).toContain('uno');
    expect(region.textContent).not.toContain('dos');
    act(() => void vi.advanceTimersByTime(12_000));
    expect(region.textContent).toContain('dos');
    act(() => void vi.advanceTimersByTime(7_000));
    expect(region.textContent).toBe('');
  });

  it('un error sí reemplaza al aviso con acción', () => {
    montar(vi.fn());
    fireEvent.click(screen.getByText('mostrar uno'));
    fireEvent.click(screen.getByText('mostrar falla'));
    expect(screen.getByRole('alert').textContent).toContain('falla');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('el ícono de estado es decorativo y el cierre no usa el carácter ✕', () => {
    montar();
    fireEvent.click(screen.getByText('mostrar uno'));
    expect(snackbar()!.querySelector('[aria-hidden="true"]')).toBeTruthy();
    expect(screen.getByRole('status').textContent).not.toContain('✕');
  });

  describe('atajo Ctrl+Z', () => {
    const ctrlZ = (destino: Element | Window = window, extra: KeyboardEventInit = {}) =>
      fireEvent.keyDown(destino, { key: 'z', ctrlKey: true, ...extra });

    it('ejecuta la acción y cierra el aviso, y lo dice en el tooltip del botón', () => {
      const alHacer = vi.fn();
      montar(alHacer, true);
      fireEvent.click(screen.getByText('mostrar uno'));
      expect(screen.getByText('Ver en bitácora').getAttribute('title')).toBe('Ver en bitácora (Ctrl+Z)');
      ctrlZ();
      expect(alHacer).toHaveBeenCalledOnce();
      expect(screen.getByRole('status').textContent).toBe('');
    });
    it('⌘Z también vale', () => {
      const alHacer = vi.fn();
      montar(alHacer, true);
      fireEvent.click(screen.getByText('mostrar uno'));
      fireEvent.keyDown(window, { key: 'Z', metaKey: true });
      expect(alHacer).toHaveBeenCalledOnce();
    });
    it('no actúa si la acción no pidió atajo, ni con Mayús ni con Alt', () => {
      const sinAtajo = vi.fn();
      montar(sinAtajo, false);
      fireEvent.click(screen.getByText('mostrar uno'));
      ctrlZ();
      expect(sinAtajo).not.toHaveBeenCalled();
      cleanup();
      const conAtajo = vi.fn();
      montar(conAtajo, true);
      fireEvent.click(screen.getByText('mostrar uno'));
      ctrlZ(window, { shiftKey: true });
      ctrlZ(window, { altKey: true });
      fireEvent.keyDown(window, { key: 'z' });
      expect(conAtajo).not.toHaveBeenCalled();
    });
    it('sobre un campo de texto no se toca: ahí deshace lo escrito', () => {
      const alHacer = vi.fn();
      montar(alHacer, true);
      fireEvent.click(screen.getByText('mostrar uno'));
      ctrlZ(screen.getByLabelText('campo'));
      expect(alHacer).not.toHaveBeenCalled();
      expect(screen.getByRole('status').textContent).toContain('uno');
    });
    it('al irse el aviso el atajo deja de valer', () => {
      const alHacer = vi.fn();
      montar(alHacer, true);
      fireEvent.click(screen.getByText('mostrar uno'));
      act(() => void vi.advanceTimersByTime(12_000));
      ctrlZ();
      expect(alHacer).not.toHaveBeenCalled();
    });
  });

  describe('salida animada', () => {
    const conMovimiento = (reducir: boolean) =>
      vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: reducir && consulta.includes('reduce'), media: consulta }));
    afterEach(() => vi.unstubAllGlobals());

    it('con movimiento baja y se desvanece 150 ms antes de quitarse', () => {
      conMovimiento(false);
      montar();
      fireEvent.click(screen.getByText('mostrar uno'));
      fireEvent.click(screen.getByLabelText('Cerrar aviso'));
      expect(snackbar()!.className).toContain('animate-bajar');
      act(() => void vi.advanceTimersByTime(149));
      expect(screen.getByRole('status').textContent).toContain('uno');
      act(() => void vi.advanceTimersByTime(1));
      expect(screen.getByRole('status').textContent).toBe('');
    });
    it('con «reducir movimiento» se quita al instante', () => {
      conMovimiento(true);
      montar();
      fireEvent.click(screen.getByText('mostrar uno'));
      fireEvent.click(screen.getByLabelText('Cerrar aviso'));
      expect(screen.getByRole('status').textContent).toBe('');
    });
    it('al cerrarse por tiempo también sale animado', () => {
      conMovimiento(false);
      montar();
      fireEvent.click(screen.getByText('mostrar uno'));
      act(() => void vi.advanceTimersByTime(7_000));
      expect(snackbar()!.className).toContain('animate-bajar');
      act(() => void vi.advanceTimersByTime(150));
      expect(screen.getByRole('status').textContent).toBe('');
    });
  });

  it('fuera de un proveedor, avisar no hace nada ni falla', () => {
    render(<Disparador texto="suelto" />);
    expect(() => fireEvent.click(screen.getByText('mostrar suelto'))).not.toThrow();
  });

  it('sobre un mapa se apila arriba en su columna de avisos, antes de las tarjetas; sin columna va arriba al centro de la pantalla', () => {
    const Vista: React.FC<{ conMapa: boolean }> = ({ conMapa }) => (
      <ProveedorAvisos>
        <Disparador texto="uno" />
        {conMapa && (
          <ColumnaAvisos solape={0}>
            <Aviso flotante tono="warn">
              tarjeta
            </Aviso>
          </ColumnaAvisos>
        )}
      </ProveedorAvisos>
    );
    const { rerender, container } = render(<Vista conMapa />);
    fireEvent.click(screen.getByText('mostrar uno'));
    const ranura = container.querySelector('[data-ranura-snackbar]')!;
    expect(ranura.textContent).toContain('uno');
    expect(ranura.nextElementSibling?.textContent).toContain('tarjeta');
    expect(document.querySelector('[data-avisos-arriba]')).toBeNull();

    rerender(<Vista conMapa={false} />);
    expect(document.querySelector('[data-avisos-arriba]')?.textContent).toContain('uno');
  });
});
