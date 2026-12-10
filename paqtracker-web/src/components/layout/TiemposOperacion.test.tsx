// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ContextoTiempos, type ValorTiempos } from './contextoTiempos';
import { IndicadorConexion } from './IndicadorConexion';
import { TiemposOperacion } from './TiemposOperacion';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const montar = (valor: ValorTiempos | null, props: { apilado?: boolean; compacto?: boolean } = {}) =>
  render(
    <ContextoTiempos.Provider value={valor}>
      <TiemposOperacion {...props} />
    </ContextoTiempos.Provider>,
  );

describe('Indicador de conexión', () => {
  it('conectado es sobrio y dice «Conectado»; sin conexión pasa a crítico y lo dice con texto', () => {
    const { rerender } = render(<IndicadorConexion conectado />);
    expect(screen.getByText('Conectado').parentElement!.className).toContain('bg-primary-50');
    rerender(<IndicadorConexion conectado={false} />);
    expect(screen.getByText('Sin conexión').parentElement!.className).toContain('bg-critical-50');
  });

  it('sobre el mapa queda solo el ícono, con su nombre para el lector, y el texto lo dice el aviso del mapa', () => {
    const { rerender } = render(<IndicadorConexion conectado compacto />);
    expect(screen.getByRole('img', { name: 'Conectado' })).toBeTruthy();
    expect(screen.queryByText('Conectado')).toBeNull();
    rerender(<IndicadorConexion conectado={false} compacto />);
    expect(screen.getByRole('img', { name: 'Sin conexión' }).className).toContain('bg-critical-50');
    expect(screen.queryByText('Sin conexión')).toBeNull();
  });
});

describe('Tiempos de la operación', () => {
  it('sin contexto (pantalla montada sola) no pinta nada', () => {
    const { container } = montar(null);
    expect(container.textContent).toBe('');
  });

  it('reúne el reloj de la operación, el real, el turno y la conexión', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', turno: '07:00–15:00', conectado: true });
    const grupo = screen.getByRole('group', { name: 'Tiempo y conexión' });
    expect(within(grupo).getByRole('group', { name: 'Reloj de la operación día a día' }).textContent).toContain('15:04:05');
    expect(within(grupo).getByRole('group', { name: 'Fecha y hora real' })).toBeTruthy();
    expect(within(grupo).getByText('Turno 07:00–15:00')).toBeTruthy();
    expect(within(grupo).getByText('Conectado')).toBeTruthy();
  });

  it('en Simulación (sin reloj de operación) queda solo la conexión', () => {
    montar({ conectado: false });
    expect(screen.queryByRole('group', { name: 'Reloj de la operación día a día' })).toBeNull();
    expect(screen.getByText('Sin conexión')).toBeTruthy();
  });

  it('en una fila el reloj real va al lado del de la operación', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', conectado: true });
    const operacion = screen.getByRole('group', { name: 'Reloj de la operación día a día' });
    const real = screen.getByRole('group', { name: 'Fecha y hora real' });
    expect(operacion.parentElement).toBe(real.parentElement);
    expect(operacion.parentElement!.className).not.toContain('flex-col');
  });

  it('en una fila compacta la conexión se ve siempre: conectada y sin conexión', () => {
    const { rerender } = montar({ reloj: '28 oct 2026 · 15:04:05', conectado: true }, { compacto: true });
    expect(screen.getByRole('img', { name: 'Conectado' })).toBeTruthy();
    rerender(
      <ContextoTiempos.Provider value={{ reloj: '28 oct 2026 · 15:04:05', conectado: false }}>
        <TiemposOperacion compacto />
      </ContextoTiempos.Provider>,
    );
    expect(screen.getByRole('img', { name: 'Sin conexión' })).toBeTruthy();
  });

  it('apilado (sobre el mapa) es una tarjeta: el real va debajo de la operación', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', turno: '07:00–15:00', conectado: true }, { apilado: true, compacto: true });
    const operacion = screen.getByRole('group', { name: 'Reloj de la operación día a día' });
    const real = screen.getByRole('group', { name: 'Fecha y hora real' });
    const tarjeta = operacion.parentElement!;
    expect(tarjeta).toBe(real.parentElement);
    expect(tarjeta.className).toContain('flex-col');
    const hijos = Array.from(tarjeta.children);
    expect(hijos.indexOf(operacion)).toBeLessThan(hijos.indexOf(real));
  });

  it('el turno se deriva del reloj de la operación: va dentro de su bloque, no con el real ni con la conexión', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', turno: '07:00–15:00', conectado: true }, { apilado: true, compacto: true });
    const operacion = within(screen.getByRole('group', { name: 'Reloj de la operación día a día' }));
    expect(operacion.getByText('Turno 07:00–15:00')).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Fecha y hora real' })).queryByText(/Turno/)).toBeNull();
  });

  it('la conexión se escribe bajo el turno, dentro del bloque del reloj que llega en vivo', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', turno: '07:00–15:00', conectado: true }, { apilado: true, compacto: true });
    const operacion = within(screen.getByRole('group', { name: 'Reloj de la operación día a día' }));
    const turno = operacion.getByText('Turno 07:00–15:00');
    const conexion = operacion.getByText('Conectado');
    expect(turno.compareDocumentPosition(conexion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Fecha y hora real' })).queryByText('Conectado')).toBeNull();
  });

  it('sin conexión la tarjeta lo dice en píldora crítica', () => {
    montar({ reloj: '28 oct 2026 · 15:04:05', conectado: false }, { apilado: true, compacto: true });
    const pildora = screen.getByText('Sin conexión').parentElement!;
    expect(pildora.className).toContain('bg-critical-50');
    expect(pildora.className).toContain('text-critical-600');
  });

  it('se pliega a una píldora con la hora y la conexión, y se recuerda', () => {
    localStorage.clear();
    const { unmount } = montar({ reloj: '28 oct 2026 · 15:04:05', conectado: true }, { apilado: true, compacto: true });
    fireEvent.click(screen.getByRole('button', { name: 'Plegar los relojes' }));
    expect(screen.queryByRole('group', { name: 'Fecha y hora real' })).toBeNull();
    const pildora = screen.getByRole('button', { name: /Mostrar los relojes/ });
    expect(pildora.getAttribute('aria-expanded')).toBe('false');
    expect(within(pildora).getByText('28 oct 2026 · 15:04:05')).toBeTruthy();
    expect(within(pildora).getByRole('img', { name: 'Conectado' })).toBeTruthy();
    // Recargar la pantalla: sigue plegada.
    unmount();
    montar({ reloj: '28 oct 2026 · 15:04:05', conectado: true }, { apilado: true, compacto: true });
    expect(screen.queryByRole('group', { name: 'Fecha y hora real' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Mostrar los relojes/ }));
    expect(screen.getByRole('group', { name: 'Fecha y hora real' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Plegar los relojes' }).getAttribute('aria-expanded')).toBe('true');
  });
});
