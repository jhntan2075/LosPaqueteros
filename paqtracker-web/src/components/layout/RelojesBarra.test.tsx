// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RelojesBarra } from './RelojesBarra';

afterEach(cleanup);

// A 1366 × 768 (la resolución de evaluación) los dos relojes muestran fecha, hora y tiempo transcurrido. jsdom no
// aplica CSS: se comprueba que esos textos no lleven una clase que los oculte por ancho (`min-[Npx]:` con N > 1366
// o `xl`/`2xl`), que es lo que ocurría cuando se mostraban solo desde 1800 px.
const MUESTRA_SOLO_EN_ANCHOS_GRANDES = /min-\[(139\d|1[4-9]\d\d|[2-9]\d{3})px\]|(^|\s)(xl|2xl):/;

describe('RelojesBarra · ancho de 1366 px', () => {
  const montar = () =>
    render(<RelojesBarra operacion="28 oct 2026 · 15:04:05" transcurridoOperacionMs={3_600_000} inicioReal={new Date(2026, 9, 28, 14, 0, 0)} />);

  it('el reloj de la operación (C12, C13) muestra fecha y tiempo transcurrido sin ocultarlos a 1366', () => {
    montar();
    const grupo = within(screen.getByRole('group', { name: 'Reloj de la operación día a día' }));
    expect(grupo.getByText('28 oct 2026').className).not.toMatch(MUESTRA_SOLO_EN_ANCHOS_GRANDES);
    expect(grupo.getByText('+0 d 01 h 00 m').className).not.toMatch(MUESTRA_SOLO_EN_ANCHOS_GRANDES);
  });

  it('el reloj real (C14, C15) aparece desde 1280 px y su fecha y tiempo transcurrido se ven siempre que aparece', () => {
    montar();
    const real = screen.getByRole('group', { name: 'Fecha y hora real' });
    expect(real.className).toContain('min-[1280px]:flex');
    const fecha = within(real).getByText(/^\d{1,2} \p{L}+ \d{4}$/u);
    const transcurrido = within(real).getByText(/^\+\d+:\d{2}:\d{2}$/);
    for (const el of [fecha, transcurrido]) {
      expect(el.className).not.toMatch(MUESTRA_SOLO_EN_ANCHOS_GRANDES);
      expect(el.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    }
  });
});
