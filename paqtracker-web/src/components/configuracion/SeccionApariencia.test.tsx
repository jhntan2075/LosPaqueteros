// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAVE_TEMA } from '../../hooks/useTema';
import { ContextoSesion } from '../sesion/contextoSesion';
import { SeccionApariencia } from './SeccionApariencia';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove('oscuro');
});

describe('Configuración · apariencia y sesión', () => {
  it('ofrece los tres temas, marca el vigente y guarda la elección', () => {
    render(<SeccionApariencia />);
    expect(screen.getByRole('button', { name: 'Automático' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Oscuro' }));
    expect(screen.getByRole('button', { name: 'Oscuro' }).getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro');
    expect(document.documentElement.classList.contains('oscuro')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Claro' }));
    expect(document.documentElement.classList.contains('oscuro')).toBe(false);
  });

  it('con sesión ofrece cerrarla (en celular es el único sitio); sin ella no', () => {
    const salir = vi.fn();
    const { unmount } = render(
      <ContextoSesion.Provider value={{ usuario: 'equipo', cerrarSesion: salir }}>
        <SeccionApariencia />
      </ContextoSesion.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(salir).toHaveBeenCalledOnce();
    unmount();
    render(<SeccionApariencia />);
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).toBeNull();
  });
});
