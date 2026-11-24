// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BarraPaneles } from './BarraPaneles';

afterEach(cleanup);

describe('BarraPaneles', () => {
  it('sin pestanas muestra las seis de siempre', () => {
    render(<BarraPaneles activa="flota" onSeleccionar={vi.fn()} />);
    expect(screen.getAllByRole('tab')).toHaveLength(6);
  });

  it('con pestanas muestra solo esas, en el orden indicado', () => {
    render(<BarraPaneles activa="flota" onSeleccionar={vi.fn()} pestanas={['flota', 'pedidos', 'almacenes', 'bitacora']} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Flota', 'Pedidos', 'Almacenes', 'Bitácora']);
  });

  it('combina className con sus clases', () => {
    render(<BarraPaneles activa={null} onSeleccionar={vi.fn()} className="w-20" />);
    expect(screen.getByRole('tablist').className).toContain('w-20');
  });
});
