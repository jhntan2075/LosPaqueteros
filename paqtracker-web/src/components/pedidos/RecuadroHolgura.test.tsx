// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecuadroHolgura } from './RecuadroHolgura';

afterEach(cleanup);

describe('Recuadro de la holgura', () => {
  it('con llegada estimada muestra la duración antes del plazo en palabras', () => {
    render(<RecuadroHolgura nivel="ROJO" holguraMinutos={16} plazoHoras={4} alLlegar />);
    expect(screen.getByText('Tiempo antes del plazo')).toBeTruthy();
    expect(screen.getByText('16 min')).toBeTruthy();
    expect(screen.queryByText(/Plazo vence/)).toBeNull();
  });

  it('con retraso al llegar indica retraso estimado en palabras', () => {
    render(<RecuadroHolgura nivel="ROJO" holguraMinutos={-12} plazoHoras={4} alLlegar />);
    expect(screen.getByText('Retraso estimado al llegar')).toBeTruthy();
    expect(screen.getByText('12 min')).toBeTruthy();
  });

  it('sin llegada estimada muestra el tiempo restante para entregar', () => {
    render(<RecuadroHolgura nivel="VERDE" holguraMinutos={120} plazoHoras={4} />);
    expect(screen.getByText('Tiempo restante para entregar')).toBeTruthy();
    expect(screen.getByText('2 h')).toBeTruthy();
  });
});
