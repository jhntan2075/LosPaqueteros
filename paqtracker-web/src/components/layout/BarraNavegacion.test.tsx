// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONSULTA_CELULAR } from '../../hooks/useConsultaMedios';
import { CLAVE_TEMA } from '../../hooks/useTema';
import { ContextoSesion } from '../sesion/contextoSesion';
import { BarraNavegacion, ESPERA_DESPLIEGUE_MS } from './BarraNavegacion';

// Navegación entre módulos: riel flotante que se despliega al dejar el ratón encima (sin botón para abrirlo) y,
// en celular, barra inferior con nombres siempre visibles (G06: los cuatro módulos se alcanzan en cualquier ancho).

const MODULOS = ['Operación', 'Pedidos', 'Simulación', 'Configuración'];
const celular = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_CELULAR, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('oscuro');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function montar(conSesion = true) {
  const cambiar = vi.fn();
  const salir = vi.fn();
  render(
    <ContextoSesion.Provider value={conSesion ? { usuario: 'equipo', cerrarSesion: salir } : null}>
      <BarraNavegacion tabActiva="operacion" onCambiarTab={cambiar} />
    </ContextoSesion.Provider>,
  );
  return { cambiar, salir };
}
const navegacion = () => screen.getByRole('navigation', { name: 'Navegación principal' });
const desplegado = () => navegacion().getAttribute('data-desplegado') === 'true';
const sobre = () => fireEvent.pointerEnter(navegacion(), { pointerType: 'mouse' });
const esperar = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('Navegación · riel (pantalla ancha)', () => {
  it('es una sola navegación con los cuatro módulos y sin botón para abrirla o cerrarla', () => {
    montar();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(within(navegacion()).getAllByRole('button').map((b) => b.textContent)).toEqual([...MODULOS, 'Salir']);
    expect(screen.queryByRole('button', { name: /menú|ocultar|mostrar|expandir|contraer/i })).toBeNull();
  });

  it('se distingue de la página con un borde azulado y una sombra suave (también la barra del tema)', () => {
    montar();
    for (const barra of [navegacion(), screen.getByRole('switch', { name: 'Modo oscuro' }).parentElement!]) {
      expect(barra.className).toContain('border-primary-600/30');
      expect(barra.className).toContain('shadow-xs');
      expect(barra.className).not.toContain('shadow-overlay');
    }
  });
  it('Salir tiene un tono rojizo, distinto al de los módulos', () => {
    montar();
    const salir = screen.getByRole('button', { name: 'Cerrar sesión' });
    expect(salir.className).toContain('text-critical-700');
    expect(salir.className).toContain('hover:bg-critical-50');
    expect(salir.className).not.toContain('text-neutral-600');
  });
  it('empieza plegado: los nombres siguen disponibles para el lector de pantalla', () => {
    montar();
    expect(desplegado()).toBe(false);
    for (const nombre of MODULOS) {
      expect(within(navegacion()).getByRole('button', { name: nombre })).toBeTruthy();
      expect(screen.getByText(nombre).className, nombre).toContain('sr-only');
    }
  });

  it('marca el módulo actual con aria-current y el azul fuerte (legible también en tema oscuro)', () => {
    montar();
    const activo = within(navegacion()).getByRole('button', { name: 'Operación' });
    expect(activo.getAttribute('aria-current')).toBe('page');
    expect(activo.className).toContain('text-primary-700');
    expect(within(navegacion()).getByRole('button', { name: 'Pedidos' }).getAttribute('aria-current')).toBeNull();
  });

  it('se despliega solo si el ratón se queda un rato encima, no al pasar de largo', () => {
    montar();
    sobre();
    esperar(ESPERA_DESPLIEGUE_MS - 50);
    expect(desplegado()).toBe(false);
    esperar(100);
    expect(desplegado()).toBe(true);
    expect(screen.getByText('Pedidos').className).not.toContain('sr-only');

    cleanup();
    montar();
    sobre();
    esperar(200);
    fireEvent.pointerLeave(navegacion(), { pointerType: 'mouse' });
    esperar(ESPERA_DESPLIEGUE_MS * 2);
    expect(desplegado()).toBe(false);
  });

  it('se pliega al salir el ratón', () => {
    montar();
    sobre();
    esperar(ESPERA_DESPLIEGUE_MS);
    expect(desplegado()).toBe(true);
    fireEvent.pointerLeave(navegacion(), { pointerType: 'mouse' });
    esperar(300);
    expect(desplegado()).toBe(false);
  });

  it('elegir con el ratón navega y repliega para no tapar el contenido nuevo', () => {
    const { cambiar } = montar();
    sobre();
    esperar(ESPERA_DESPLIEGUE_MS);
    fireEvent.click(within(navegacion()).getByRole('button', { name: 'Pedidos' }), { detail: 1 });
    expect(cambiar).toHaveBeenCalledWith('pedidos');
    expect(desplegado()).toBe(false);
  });

  it('Esc lo pliega', () => {
    montar();
    sobre();
    esperar(ESPERA_DESPLIEGUE_MS);
    fireEvent.keyDown(navegacion(), { key: 'Escape' });
    expect(desplegado()).toBe(false);
  });

  it('un toque muestra los nombres unos segundos y vuelve a plegar', () => {
    montar();
    fireEvent.pointerDown(navegacion(), { pointerType: 'touch' });
    expect(desplegado()).toBe(true);
    esperar(3000);
    expect(desplegado()).toBe(false);
  });

  it('el interruptor de tema alterna claro y oscuro, en una barra propia abajo a la izquierda, fuera de la navegación', () => {
    montar();
    const interruptor = screen.getByRole('switch', { name: 'Modo oscuro' });
    expect(navegacion().contains(interruptor)).toBe(false);
    for (const clase of ['fixed', 'bottom-3', 'left-3']) expect(interruptor.parentElement!.className, clase).toContain(clase);
    expect(interruptor.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(interruptor);
    expect(interruptor.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.classList.contains('oscuro')).toBe(true);
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro');
    fireEvent.click(interruptor);
    expect(interruptor.getAttribute('aria-checked')).toBe('false');
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('claro');
  });

  it('el interruptor muestra el sol y la luna a la vez, y el deslizador marca el modo activo', () => {
    montar();
    const interruptor = screen.getByRole('switch', { name: 'Modo oscuro' });
    expect(interruptor.querySelectorAll('svg')).toHaveLength(2);
    const deslizador = interruptor.querySelector('[data-deslizador]')!;
    expect(deslizador.className).not.toContain('translate-y-9');
    fireEvent.click(interruptor);
    expect(deslizador.className).toContain('translate-y-9');
    expect(interruptor.getAttribute('title')).toBe('Cambiar a modo claro');
  });

  it('el interruptor sigue al tema que ya hay (también el elegido en otro sitio)', async () => {
    localStorage.setItem(CLAVE_TEMA, 'oscuro');
    montar();
    // La clase de <html> se aplica al montar y el interruptor la lee por un observador (asíncrono).
    await act(async () => {});
    expect(screen.getByRole('switch', { name: 'Modo oscuro' }).getAttribute('aria-checked')).toBe('true');
  });

  it('Salir va separado de los módulos y cierra la sesión', () => {
    const { salir } = montar();
    const boton = within(navegacion()).getByRole('button', { name: 'Cerrar sesión' });
    expect(boton.parentElement!.className).toMatch(/border-t/);
    fireEvent.click(boton);
    expect(salir).toHaveBeenCalledOnce();
  });

  it('sin sesión no hay Salir', () => {
    montar(false);
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).toBeNull();
  });
});

describe('Navegación · celular', () => {
  it('es una barra inferior con los cuatro módulos y su nombre siempre visible', () => {
    celular();
    montar();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(navegacion().className).toContain('bottom-0');
    for (const nombre of MODULOS) {
      const boton = within(navegacion()).getByRole('button', { name: nombre });
      expect(within(boton).getByText(nombre).className, nombre).not.toContain('sr-only');
    }
    expect(within(navegacion()).queryByRole('button', { name: 'Cerrar sesión' })).toBeNull();
    // El tema se cambia desde Configuración.
    expect(screen.queryByRole('switch', { name: 'Modo oscuro' })).toBeNull();
  });

  it('elegir un módulo lo abre, y el actual queda marcado', () => {
    celular();
    const { cambiar } = montar();
    expect(within(navegacion()).getByRole('button', { name: 'Operación' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(navegacion()).getByRole('button', { name: 'Simulación' }));
    expect(cambiar).toHaveBeenCalledWith('simulacion');
  });
});
