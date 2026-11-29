// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import type { RefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCerrarConEscape } from './useCerrarConEscape';

const escape = (objetivo: EventTarget = window) => {
  const evento = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  objetivo.dispatchEvent(evento);
  return evento;
};

afterEach(cleanup);

describe('useCerrarConEscape', () => {
  it('con el componente abierto, Escape lo cierra y consume el evento', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(true, onCerrar));
    const evento = escape();
    expect(onCerrar).toHaveBeenCalledTimes(1);
    expect(evento.defaultPrevented).toBe(true);
  });

  it('cerrado, no hace nada', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(false, onCerrar));
    const evento = escape();
    expect(onCerrar).not.toHaveBeenCalled();
    expect(evento.defaultPrevented).toBe(false);
  });

  it('ignora otras teclas', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(true, onCerrar));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it('no cierra si el evento ya venía consumido', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(true, onCerrar));
    const evento = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    evento.preventDefault();
    window.dispatchEvent(evento);
    expect(onCerrar).not.toHaveBeenCalled();
  });

  it('con una lista desplegable abierta en el foco (aria-expanded), Escape es de la lista y no cierra el panel', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(true, onCerrar));
    const entrada = document.createElement('input');
    entrada.setAttribute('role', 'combobox');
    entrada.setAttribute('aria-expanded', 'true');
    document.body.appendChild(entrada);
    const evento = escape(entrada);
    expect(onCerrar).not.toHaveBeenCalled();
    expect(evento.defaultPrevented).toBe(false);
    entrada.setAttribute('aria-expanded', 'false');
    escape(entrada);
    expect(onCerrar).toHaveBeenCalledTimes(1);
    entrada.remove();
  });

  it('un botón con aria-expanded (el que abre el panel) no bloquea el Escape', () => {
    const onCerrar = vi.fn();
    renderHook(() => useCerrarConEscape(true, onCerrar));
    const boton = document.createElement('button');
    boton.setAttribute('aria-expanded', 'true');
    document.body.appendChild(boton);
    escape(boton);
    expect(onCerrar).toHaveBeenCalledTimes(1);
    boton.remove();
  });

  describe('con varias capas abiertas', () => {
    it('Escape cierra solo la última que se abrió; al cerrarla, la siguiente cierra la de abajo', () => {
      const cerrarA = vi.fn();
      const cerrarB = vi.fn();
      const { rerender } = renderHook(({ abierto }) => useCerrarConEscape(abierto, cerrarB), { initialProps: { abierto: false } });
      renderHook(() => useCerrarConEscape(true, cerrarA));
      rerender({ abierto: true });
      // A se abrió antes que B, aunque B se haya montado antes.
      const primero = escape();
      expect(cerrarB).toHaveBeenCalledTimes(1);
      expect(cerrarA).not.toHaveBeenCalled();
      expect(primero.defaultPrevented).toBe(true);
      rerender({ abierto: false });
      escape();
      expect(cerrarA).toHaveBeenCalledTimes(1);
      expect(cerrarB).toHaveBeenCalledTimes(1);
    });

    it('un onCerrar nuevo en cada render no cambia la posición de la capa', () => {
      const cerrarB = vi.fn();
      const cerrarA = vi.fn();
      const a = renderHook(({ cerrar }) => useCerrarConEscape(true, cerrar), { initialProps: { cerrar: () => {} } });
      renderHook(() => useCerrarConEscape(true, cerrarB));
      a.rerender({ cerrar: cerrarA });
      escape();
      expect(cerrarB).toHaveBeenCalledTimes(1);
      expect(cerrarA).not.toHaveBeenCalled();
    });

    it('al desmontar la de arriba, Escape vuelve a la de abajo', () => {
      const cerrarA = vi.fn();
      const cerrarB = vi.fn();
      renderHook(() => useCerrarConEscape(true, cerrarA));
      const b = renderHook(() => useCerrarConEscape(true, cerrarB));
      b.unmount();
      escape();
      expect(cerrarA).toHaveBeenCalledTimes(1);
      expect(cerrarB).not.toHaveBeenCalled();
    });
  });
  describe('capas de un módulo oculto (elemento asociado)', () => {
    // jsdom no calcula el diseño (getClientRects siempre vacío), por eso el hook mira `display` en los ancestros:
    // un padre con `display: none` en línea equivale al `hidden` de Tailwind con el que App oculta un módulo.
    const montarCapas = () => {
      const oculto = document.createElement('div');
      oculto.style.display = 'none';
      const dentroDelOculto = document.createElement('div');
      oculto.appendChild(dentroDelOculto);
      const visible = document.createElement('div');
      document.body.append(oculto, visible);
      return { oculto, visible, refOculto: { current: dentroDelOculto } as RefObject<HTMLElement>, refVisible: { current: visible } as RefObject<HTMLElement> };
    };
    afterEach(() => {
      document.body.innerHTML = '';
    });

    it('salta la capa más alta si su elemento no se ve (módulo oculto) y cierra la visible de abajo', () => {
      const { refOculto, refVisible } = montarCapas();
      const cerrarVisible = vi.fn();
      const cerrarOculta = vi.fn();
      renderHook(() => useCerrarConEscape(true, cerrarVisible, refVisible));
      renderHook(() => useCerrarConEscape(true, cerrarOculta, refOculto)); // se abrió después: está "arriba"
      const evento = escape();
      expect(cerrarOculta).not.toHaveBeenCalled();
      expect(cerrarVisible).toHaveBeenCalledTimes(1);
      expect(evento.defaultPrevented).toBe(true);
    });

    it('si solo hay capas ocultas, no consume el Escape', () => {
      const { refOculto } = montarCapas();
      const cerrarOculta = vi.fn();
      renderHook(() => useCerrarConEscape(true, cerrarOculta, refOculto));
      const evento = escape();
      expect(cerrarOculta).not.toHaveBeenCalled();
      expect(evento.defaultPrevented).toBe(false);
    });

    it('una capa sin elemento asociado cuenta siempre como visible', () => {
      const { refOculto } = montarCapas();
      const cerrarSinElemento = vi.fn();
      renderHook(() => useCerrarConEscape(true, cerrarSinElemento));
      renderHook(() => useCerrarConEscape(true, vi.fn(), refOculto));
      escape();
      expect(cerrarSinElemento).toHaveBeenCalledTimes(1);
    });
  });
});
