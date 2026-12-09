// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CLAVE_TIEMPOS_PLEGADOS, TarjetaTiempos } from './TarjetaTiempos';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const montar = (conectado = true) =>
  render(
    <TarjetaTiempos conectado={conectado} resumen={<span>2 ene 2026 · 10:14:49</span>}>
      <div>Fecha y hora simulada</div>
    </TarjetaTiempos>,
  );

describe('TarjetaTiempos', () => {
  it('empieza desplegada y, plegada, es solo un reloj que muestra la hora al pasar el mouse; el clic la vuelve a abrir', () => {
    montar();
    expect(screen.getByText('Fecha y hora simulada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Plegar los relojes' }));
    expect(localStorage.getItem(CLAVE_TIEMPOS_PLEGADOS)).toBe('1');
    const reloj = screen.getByRole('button', { name: /Mostrar los relojes/ });
    expect(reloj.hasAttribute('data-relojes-plegados')).toBe(true);
    // La hora está oculta a la vista (ancho 0) hasta pasar el mouse o enfocar; el lector la lee siempre.
    const resumen = reloj.querySelector('[data-resumen-relojes]')!;
    expect(resumen.className).toContain('max-w-0');
    expect(resumen.className).toContain('group-hover:max-w-xs');
    expect(resumen.className).toContain('group-focus-visible:max-w-xs');
    expect(reloj.textContent).toContain('10:14:49');
    fireEvent.click(reloj);
    expect(screen.getByText('Fecha y hora simulada')).toBeTruthy();
  });

  it('sin conexión el reloj plegado lleva un punto rojo, visible sin pasar el mouse', () => {
    localStorage.setItem(CLAVE_TIEMPOS_PLEGADOS, '1');
    montar(false);
    expect(screen.getByRole('button', { name: /Mostrar los relojes/ }).querySelector('.bg-critical-600')).toBeTruthy();
  });

  it('plegadaPorDefecto solo rige si el navegador no recuerda otra cosa', () => {
    const { unmount } = render(<TarjetaTiempos plegadaPorDefecto resumen="x">tarjeta</TarjetaTiempos>);
    expect(screen.getByRole('button', { name: /Mostrar los relojes/ })).toBeTruthy();
    unmount();
    localStorage.setItem(CLAVE_TIEMPOS_PLEGADOS, '0');
    render(<TarjetaTiempos plegadaPorDefecto resumen="x">tarjeta</TarjetaTiempos>);
    expect(screen.getByText('tarjeta')).toBeTruthy();
  });
});
