// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Flota', 'Pedidos', 'Almacenes', 'Eventos']);
  });

  it('combina className con sus clases', () => {
    render(<BarraPaneles activa={null} onSeleccionar={vi.fn()} className="w-20" />);
    expect(screen.getByRole('tablist').className).toContain('w-20');
  });

  it('la orientación es vertical por defecto y se puede poner horizontal', () => {
    render(<BarraPaneles activa={null} onSeleccionar={vi.fn()} />);
    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('vertical');
    cleanup();
    render(<BarraPaneles activa={null} onSeleccionar={vi.fn()} orientacion="horizontal" />);
    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('horizontal');
  });
});

describe('BarraPaneles · teclado, panel integrado y nombres', () => {
  const pestanas = ['incidencias', 'flota', 'almacenes', 'pedidos', 'bitacora'] as const;
  const tab = (nombre: RegExp | string) => screen.getByRole('tab', { name: nombre });

  it('flechas, Inicio y Fin cambian de pestaña y solo la activa entra en el orden de tabulación', () => {
    const onSeleccionar = vi.fn();
    render(<BarraPaneles integrada activa="flota" pestanas={[...pestanas]} onSeleccionar={onSeleccionar} />);
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
    fireEvent.keyDown(tab('Flota'), { key: 'ArrowRight' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('almacenes');
    fireEvent.keyDown(tab('Flota'), { key: 'ArrowLeft' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('incidencias');
    fireEvent.keyDown(tab('Flota'), { key: 'End' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('bitacora');
    expect(document.activeElement).toBe(tab('Eventos'));
    fireEvent.keyDown(tab('Eventos'), { key: 'Home' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('incidencias');
  });

  it('cerrada, las flechas solo mueven el foco y la primera es la que entra con Tab', () => {
    const onSeleccionar = vi.fn();
    render(<BarraPaneles activa={null} pestanas={[...pestanas]} onSeleccionar={onSeleccionar} />);
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    fireEvent.keyDown(tab('Incidencias'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(tab('Flota'));
    expect(onSeleccionar).not.toHaveBeenCalled();
  });

  it('integrada muestra "Ocultar panel de trabajo" y llama a onOcultar', () => {
    const onOcultar = vi.fn();
    render(<BarraPaneles integrada activa="flota" onSeleccionar={vi.fn()} onOcultar={onOcultar} />);
    const ocultar = screen.getByRole('button', { name: 'Ocultar panel de trabajo' });
    expect(ocultar.className).toContain('min-w-7');
    fireEvent.click(ocultar);
    expect(onOcultar).toHaveBeenCalled();
  });

  it('la pestaña de la bitácora se llama Eventos', () => {
    render(<BarraPaneles activa="bitacora" onSeleccionar={vi.fn()} />);
    expect(tab('Eventos')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Bitácora' })).toBeNull();
  });

  it('angosta: la inactiva conserva nombre accesible y title', () => {
    render(<BarraPaneles integrada activa="flota" onSeleccionar={vi.fn()} />);
    const inactiva = tab('Pedidos');
    expect(inactiva.getAttribute('title')).toBe('Pedidos');
    expect(inactiva.textContent).toContain('Pedidos');
    const rotulo = Array.from(inactiva.querySelectorAll('span')).find((s) => s.textContent === 'Pedidos')!;
    expect(rotulo.className).toContain('sr-only');
    expect(Array.from(tab('Flota').querySelectorAll('span')).find((s) => s.textContent === 'Flota')!.className).not.toContain('sr-only');
  });
});
