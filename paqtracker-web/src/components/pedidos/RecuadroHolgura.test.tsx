// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecuadroHolgura } from './RecuadroHolgura';

afterEach(cleanup);

describe('Recuadro de la holgura', () => {
  it('con llegada estimada la llama margen al llegar y dice aparte lo que falta para que venza el plazo', () => {
    render(<RecuadroHolgura nivel="ROJO" holgura="00:16" holguraMinutos={16} plazoHoras={4} alLlegar faltaLimite="vence en 40 min" />);
    expect(screen.getByText('Margen con el que llega')).toBeTruthy();
    expect(screen.getByText('Plazo vence en 40 min')).toBeTruthy();
    expect(screen.queryByText('Tiempo restante para entregar')).toBeNull();
  });

  it('sin llegada estimada es el tiempo restante y no repite el plazo', () => {
    render(<RecuadroHolgura nivel="VERDE" holgura="02:00" holguraMinutos={120} plazoHoras={4} faltaLimite="vence en 2 h" />);
    expect(screen.getByText('Tiempo restante para entregar')).toBeTruthy();
    expect(screen.queryByText(/^Plazo /)).toBeNull();
  });
});
