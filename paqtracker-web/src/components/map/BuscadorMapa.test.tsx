// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { opcionesBusqueda } from '../../lib/busquedaMapa';
import { datosRubrica } from '../../test/rubrica/escenario';
import { BuscadorMapa } from './BuscadorMapa';
import type { DestinoMapa } from './GridMap';

const destinos: DestinoMapa[] = [
  { pedido: '#1001', destino: { x: 27, y: 24 }, nivel: 'VERDE', holgura: '2 h', unidad: 'A-01' },
];
const opciones = opcionesBusqueda(destinos, datosRubrica().flota);

afterEach(cleanup);

describe('BuscadorMapa', () => {
  it('compacto es una lupa que se abre al pasar el mouse o al enfocarla, y con texto no vuelve a plegarse', () => {
    render(<BuscadorMapa opciones={opciones} onElegir={() => {}} tamano="compacto" />);
    const pildora = screen.getByRole('search');
    const entrada = screen.getByRole('combobox', { name: 'Buscar pedido o unidad en el mapa' });
    expect(pildora.hasAttribute('data-plegable')).toBe(true);
    // Como el buscador del cliente de Lliclla: crece al pasar el mouse, con transición, sin empujar nada.
    expect(pildora.className).toMatch(/(^| )w-11( |$)/);
    expect(pildora.className).toContain('hover:w-44');
    expect(pildora.className).toContain('focus-within:w-44');
    expect(entrada.className).toContain('group-hover:opacity-100');
    expect(entrada.className).toContain('group-focus-within:opacity-100');
    fireEvent.change(entrada, { target: { value: 'A-0' } });
    expect(pildora.hasAttribute('data-plegable')).toBe(false);
    expect(pildora.className).toMatch(/(^| )w-44( |$)/);
  });
  it('sigue el patrón combobox: escribir abre las sugerencias y las flechas las recorren', () => {
    const onElegir = vi.fn();
    render(<BuscadorMapa opciones={opciones} onElegir={onElegir} />);
    const entrada = screen.getByRole('combobox', { name: 'Buscar pedido o unidad en el mapa' });
    fireEvent.change(entrada, { target: { value: 'a-0' } });
    expect(entrada.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(entrada, { key: 'ArrowDown' });
    const activa = screen.getAllByRole('option')[0];
    expect(entrada.getAttribute('aria-activedescendant')).toBe(activa.id);
    expect(activa.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(entrada, { key: 'Enter' });
    expect(onElegir).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'A-01' }));
  });
  it('Enter sin sugerencia activa busca la coincidencia exacta (como hoy)', () => {
    const onElegir = vi.fn();
    render(<BuscadorMapa opciones={opciones} onElegir={onElegir} />);
    const entrada = screen.getByLabelText('Buscar pedido o unidad en el mapa');
    fireEvent.change(entrada, { target: { value: 'Central' } });
    fireEvent.submit(entrada.closest('form')!);
    expect(onElegir).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'CENTRAL' }));
  });
  it('sin resultados lo dice y sugiere un ejemplo', () => {
    render(<BuscadorMapa opciones={opciones} onElegir={() => {}} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zzz' } });
    expect(screen.getByRole('status').textContent).toMatch(/No hay pedidos, unidades ni almacenes en el mapa con «zzz»/);
    expect(screen.getByRole('status').textContent).toContain('Prueba con un código como A-01 o #1001.');
  });
  it('Esc cierra las sugerencias y marca el evento como atendido', () => {
    render(<BuscadorMapa opciones={opciones} onElegir={() => {}} />);
    const entrada = screen.getByRole('combobox');
    fireEvent.change(entrada, { target: { value: 'a-0' } });
    const evento = createEvent.keyDown(entrada, { key: 'Escape' });
    fireEvent(entrada, evento);
    expect(evento.defaultPrevented).toBe(true);
    expect(entrada.getAttribute('aria-expanded')).toBe('false');
  });
  it('el clic en una opción la elige y vacía el campo', () => {
    const onElegir = vi.fn();
    render(<BuscadorMapa opciones={opciones} onElegir={onElegir} />);
    const entrada = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(entrada, { target: { value: 'a-0' } });
    fireEvent.mouseDown(screen.getAllByRole('option')[1]);
    expect(onElegir).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'A-02' }));
    expect(entrada.value).toBe('');
  });
  it('ArrowUp desde ninguna activa va a la última sugerencia', () => {
    render(<BuscadorMapa opciones={opciones} onElegir={() => {}} />);
    const entrada = screen.getByRole('combobox');
    fireEvent.change(entrada, { target: { value: 'a-0' } });
    fireEvent.keyDown(entrada, { key: 'ArrowUp' });
    const visibles = screen.getAllByRole('option');
    expect(entrada.getAttribute('aria-activedescendant')).toBe(visibles[visibles.length - 1].id);
  });
  it('la sugerencia activa se desplaza a la vista al recorrerlas con las flechas', () => {
    const desplazar = vi.fn();
    HTMLElement.prototype.scrollIntoView = desplazar; // jsdom no lo implementa
    try {
      render(<BuscadorMapa opciones={opciones} onElegir={() => {}} />);
      const entrada = screen.getByRole('combobox');
      fireEvent.change(entrada, { target: { value: '-' } });
      const visibles = screen.getAllByRole('option');
      expect(visibles.length).toBeGreaterThan(2);
      fireEvent.keyDown(entrada, { key: 'ArrowDown' });
      expect(desplazar).toHaveBeenCalledTimes(1);
      expect(desplazar.mock.contexts[0]).toBe(visibles[0]);
      expect(desplazar).toHaveBeenLastCalledWith({ block: 'nearest' });
      fireEvent.keyDown(entrada, { key: 'ArrowDown' });
      fireEvent.keyDown(entrada, { key: 'ArrowDown' });
      expect(desplazar).toHaveBeenCalledTimes(3);
      expect(desplazar.mock.contexts[2]).toBe(visibles[2]);
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  });
});
