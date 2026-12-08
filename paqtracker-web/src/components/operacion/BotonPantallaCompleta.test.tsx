// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProveedorAnuncios } from '../layout/Anuncios';
import { BotonPantallaCompleta } from './BotonPantallaCompleta';

afterEach(cleanup);

describe('BotonPantallaCompleta', () => {
  it('inactivo: se llama "Pantalla completa", con el atajo en el título, y alterna al pulsarlo', () => {
    const alternar = vi.fn();
    render(<BotonPantallaCompleta activa={false} onAlternar={alternar} atajo="P" />);
    const boton = screen.getByRole('button', { name: 'Pantalla completa' });
    expect(boton.getAttribute('title')).toBe('Pantalla completa (P)');
    expect(boton.querySelector('.lucide-maximize-2')).toBeTruthy();
    fireEvent.click(boton);
    expect(alternar).toHaveBeenCalledTimes(1);
  });

  it('activo: se llama "Salir de pantalla completa" y cambia de ícono', () => {
    render(<BotonPantallaCompleta activa onAlternar={() => {}} />);
    const boton = screen.getByRole('button', { name: 'Salir de pantalla completa' });
    expect(boton.getAttribute('title')).toBe('Salir de pantalla completa');
    expect(boton.querySelector('.lucide-minimize-2')).toBeTruthy();
    expect(boton.getAttribute('aria-pressed')).toBeNull();
  });

  it('al entrar anuncia el cambio a los lectores de pantalla', () => {
    const { container, rerender } = render(
      <ProveedorAnuncios>
        <BotonPantallaCompleta activa={false} onAlternar={() => {}} />
      </ProveedorAnuncios>,
    );
    expect(container.querySelector('[data-anuncios]')!.textContent).toBe('');
    rerender(
      <ProveedorAnuncios>
        <BotonPantallaCompleta activa onAlternar={() => {}} />
      </ProveedorAnuncios>,
    );
    expect(container.querySelector('[data-anuncios]')!.textContent).toBe('Pantalla completa activada');
  });
});
