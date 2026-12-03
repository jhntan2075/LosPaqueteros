// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR } from '../../hooks/useConsultaMedios';
import { ContextoSesion } from '../sesion/contextoSesion';
import { TopNavbar } from './TopNavbar';

// Barra superior: los cinco módulos se alcanzan en cualquier ancho (G06: también desde el celular).

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const MODULOS = ['Operación', 'Pedidos', 'Simulación', 'Métricas', 'Configuración'];
const celular = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_CELULAR, addEventListener() {}, removeEventListener() {} }));

function montar() {
  const cambiar = vi.fn();
  const salir = vi.fn();
  render(
    <ContextoSesion.Provider value={{ usuario: 'equipo', cerrarSesion: salir }}>
      <TopNavbar tabActiva="operacion" onCambiarTab={cambiar} relojSimulado="28 oct 2026 · 15:04:05" turno="07:00–15:00" />
    </ContextoSesion.Provider>,
  );
  return { cambiar, salir };
}
const menu = () => screen.getByRole('button', { name: 'Menú de módulos' });
const navegacion = () => screen.queryByRole('navigation', { name: 'Navegación principal' });

describe('Barra superior · pantalla ancha', () => {
  it('muestra los cinco módulos con nombre; si falta ancho el nombre queda para el lector de pantalla', () => {
    montar();
    for (const nombre of MODULOS) {
      const boton = within(navegacion()!).getByRole('button', { name: nombre });
      expect(boton.getAttribute('title'), nombre).toBe(nombre);
      expect(within(boton).getByText(nombre).className, nombre).toMatch(/sr-only (lg|xl):not-sr-only/);
    }
    expect(screen.queryByRole('button', { name: 'Menú de módulos' })).toBeNull();
  });

  it('la pestaña activa usa el azul fuerte, legible también en tema oscuro', () => {
    montar();
    const activa = within(navegacion()!).getByRole('button', { name: 'Operación' });
    expect(activa.getAttribute('aria-current')).toBe('page');
    expect(activa.className).toContain('text-primary-700');
  });
});

describe('Barra superior · celular', () => {
  it('los módulos van en un menú, cerrado al empezar', () => {
    celular();
    montar();
    expect(menu().getAttribute('aria-expanded')).toBe('false');
    expect(navegacion()).toBeNull();
  });

  it('abre con los cinco módulos, marca el actual y le da el foco', () => {
    celular();
    montar();
    fireEvent.click(menu());
    expect(menu().getAttribute('aria-expanded')).toBe('true');
    expect(within(navegacion()!).getAllByRole('button').map((b) => b.textContent)).toEqual(MODULOS);
    const actual = within(navegacion()!).getByRole('button', { name: 'Operación' });
    expect(actual.getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(actual);
  });

  it('elegir un módulo lo abre y cierra el menú', () => {
    celular();
    const { cambiar } = montar();
    fireEvent.click(menu());
    fireEvent.click(within(navegacion()!).getByRole('button', { name: 'Pedidos' }));
    expect(cambiar).toHaveBeenCalledWith('pedidos');
    expect(navegacion()).toBeNull();
  });

  it('Esc y un toque fuera lo cierran; con Esc el foco vuelve al botón', () => {
    celular();
    montar();
    fireEvent.click(menu());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(navegacion()).toBeNull();
    expect(document.activeElement).toBe(menu());
    fireEvent.click(menu());
    fireEvent.pointerDown(document.body);
    expect(navegacion()).toBeNull();
  });

  it('el tema y Salir van dentro del menú; los relojes y la conexión siguen en la barra', () => {
    celular();
    const { salir } = montar();
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Reloj de la operación día a día' })).toBeTruthy();
    expect(screen.getByText('Conectado')).toBeTruthy();
    fireEvent.click(menu());
    expect(screen.getByRole('button', { name: /^Tema:/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(salir).toHaveBeenCalled();
  });
});

describe('Barra superior · relojes de la corrida de Simulación', () => {
  it('en Simulación ofrece el hueco donde la corrida pinta sus relojes y reduce marca y pestañas a íconos', () => {
    const hueco = vi.fn();
    render(<TopNavbar tabActiva="simulacion" onCambiarTab={() => {}} ranuraRelojes={hueco} />);
    expect(hueco).toHaveBeenCalledWith(expect.any(HTMLElement));
    // Las pestañas inactivas dejan solo el ícono (el nombre queda para el lector de pantalla); la activa conserva el suyo.
    const nav = within(navegacion()!);
    expect(within(nav.getByRole('button', { name: 'Operación' })).getByText('Operación').className).toBe('sr-only');
    expect(within(nav.getByRole('button', { name: 'Simulación' })).getByText('Simulación').className).toContain('lg:not-sr-only');
  });

  it('fuera de Simulación, o en celular, no ofrece el hueco', () => {
    const hueco = vi.fn();
    const { rerender } = render(<TopNavbar tabActiva="operacion" onCambiarTab={() => {}} ranuraRelojes={hueco} />);
    expect(hueco).not.toHaveBeenCalled();
    celular();
    rerender(<TopNavbar tabActiva="simulacion" onCambiarTab={() => {}} ranuraRelojes={hueco} />);
    expect(hueco).not.toHaveBeenCalled();
  });
});
