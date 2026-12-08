// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BarraAvance, ChipFiltro, OrdenarPor } from './Filtros';

afterEach(cleanup);

describe('ChipFiltro', () => {
  it('muestra la cantidad entre paréntesis y la oculta cuando es 0', () => {
    render(
      <>
        <ChipFiltro seleccionado={false} conteo={3}>Críticos</ChipFiltro>
        <ChipFiltro seleccionado={false} conteo={0}>En espera</ChipFiltro>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Críticos (3)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'En espera' })).toBeTruthy();
  });

  it('marca el seleccionado con aria-pressed y la misma altura compacta de todo control', () => {
    render(<ChipFiltro seleccionado>Todos</ChipFiltro>);
    const chip = screen.getByRole('button', { name: 'Todos' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(chip.className).toContain('h-6');
    expect(chip.querySelector('svg')).toBeTruthy();
  });
});

describe('BarraAvance', () => {
  it('es una línea de 4 px; con etiqueta es un meter y sin ella es decorativa', () => {
    const { container } = render(<BarraAvance fraccion={0.4} relleno="bg-primary-600" etiqueta="Carga" />);
    const barra = screen.getByRole('meter', { name: 'Carga' });
    expect(barra.className).toContain('h-1');
    expect(barra.getAttribute('aria-valuenow')).toBe('40');
    cleanup();
    const { container: otro } = render(<BarraAvance fraccion={2} relleno="bg-primary-600" />);
    expect(otro.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
    expect((otro.firstElementChild!.firstElementChild as HTMLElement).style.width).toBe('100%');
    expect(container).toBeTruthy();
  });
});

describe('OrdenarPor', () => {
  it('cambia el criterio y el sentido', () => {
    const onCambiar = vi.fn();
    const onSentido = vi.fn();
    render(
      <OrdenarPor
        id="orden-prueba"
        valor="a"
        opciones={[{ valor: 'a', etiqueta: 'A' }, { valor: 'b', etiqueta: 'B' }]}
        onCambiar={onCambiar}
        descendente={false}
        onAlternarSentido={onSentido}
      />,
    );
    fireEvent.change(screen.getByLabelText('Ordenar por'), { target: { value: 'b' } });
    expect(onCambiar).toHaveBeenCalledWith('b');
    fireEvent.click(screen.getByRole('button', { name: 'Orden ascendente; cambiar a descendente' }));
    expect(onSentido).toHaveBeenCalled();
  });
});
