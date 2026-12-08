// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { useRaizDeVentanas } from './useRaizDeVentanas';

// Lo que el navegador pinta en pantalla completa es el elemento ampliado y su contenido: las ventanas y avisos que se
// montan fuera (document.body) desaparecen. Este hook dice dónde montarlos.

const ampliar = (elemento: Element | null) => {
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => elemento });
  act(() => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'fullscreenElement');
});

describe('useRaizDeVentanas', () => {
  it('sin pantalla completa, el body', () => {
    const { result } = renderHook(() => useRaizDeVentanas());
    expect(result.current).toBe(document.body);
  });

  it('con un elemento ampliado, ese elemento; al salir, vuelve al body', () => {
    const modulo = document.createElement('div');
    document.body.append(modulo);
    const { result } = renderHook(() => useRaizDeVentanas());
    ampliar(modulo);
    expect(result.current).toBe(modulo);
    ampliar(null);
    expect(result.current).toBe(document.body);
    modulo.remove();
  });

  it('un portal hacia la raíz se ve dentro del elemento ampliado y vuelve al body al salir', () => {
    const modulo = document.createElement('div');
    document.body.append(modulo);
    const Ventana = () => createPortal(<p>Ventana</p>, useRaizDeVentanas());
    render(<Ventana />);
    expect(screen.getByText('Ventana').parentElement).toBe(document.body);
    ampliar(modulo);
    expect(screen.getByText('Ventana').parentElement).toBe(modulo);
    ampliar(null);
    expect(screen.getByText('Ventana').parentElement).toBe(document.body);
    modulo.remove();
  });
});

describe('Ventanas y avisos montados en document.body', () => {
  // En pantalla completa lo que está fuera del elemento ampliado no se ve: todo portal usa useRaizDeVentanas.
  const permitidos = ['/hooks/useRaizDeVentanas.ts', '/components/pedidos/ColaPedidos.tsx'];
  const fuentes = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<
    string,
    string
  >;

  it('ningún portal apunta a document.body fuera de la lista permitida', () => {
    // La guardia lee las fuentes y no excluye por error lo que debe vigilar (ColaPedidos sí se lee y sí usa body).
    const cola = Object.entries(fuentes).find(([ruta]) => ruta.endsWith('/components/pedidos/ColaPedidos.tsx'));
    expect(cola?.[1]).toMatch(/createPortal\([\s\S]*document\.body/);
    const infractores = Object.entries(fuentes)
      .filter(([ruta, texto]) => !permitidos.some((p) => ruta.endsWith(p)) && /createPortal\(/.test(texto) && /document\.body/.test(texto))
      .map(([ruta]) => ruta);
    expect(infractores).toEqual([]);
  });
});
