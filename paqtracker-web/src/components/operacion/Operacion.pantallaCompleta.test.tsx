// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepararEntornoMapa } from '../../test/rubrica/escenario';
import { montarOperacion } from '../../test/rubrica/montaje';

// Pantalla completa del mapa de Operación: el botón junto a "Solo mapa", la tecla P (desactivable) y lo que flota
// (diálogos) dentro del módulo ampliado. La API del navegador se simula: jsdom no la trae.

let elementoAmpliado: Element | null = null;
const cambiarElementoAmpliado = (elemento: Element | null) => {
  elementoAmpliado = elemento;
  act(() => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};
const modulo = () => document.querySelector<HTMLElement>('[data-area]')!.parentElement!;

const instalarApi = () => {
  const pedir = vi.fn(async function (this: HTMLElement) {
    cambiarElementoAmpliado(this);
  });
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, writable: true, value: pedir });
  return pedir;
};

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  elementoAmpliado = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => elementoAmpliado });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
});

describe('Operación · pantalla completa', () => {
  it('el botón está junto a "Solo mapa" y pide la pantalla completa sobre el módulo', async () => {
    const pedir = instalarApi();
    montarOperacion();
    const solo = screen.getByRole('button', { name: 'Solo mapa' });
    const boton = screen.getByRole('button', { name: 'Pantalla completa' });
    expect(solo.nextElementSibling).toBe(boton);
    expect(boton.getAttribute('title')).toBe('Pantalla completa (P)');
    await act(async () => {
      fireEvent.click(boton);
    });
    expect(pedir.mock.contexts[0]).toBe(modulo());
    expect(screen.getByRole('button', { name: 'Salir de pantalla completa' })).toBeTruthy();
  });

  it('la tecla P entra y, con la pantalla completa activa, sale', async () => {
    const pedir = instalarApi();
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, writable: true, value: vi.fn(async () => cambiarElementoAmpliado(null)) });
    montarOperacion();
    await act(async () => {
      fireEvent.keyDown(window, { key: 'p' });
    });
    expect(pedir).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.keyDown(window, { key: 'P' });
    });
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Pantalla completa' })).toBeTruthy();
    Reflect.deleteProperty(document, 'exitFullscreen');
  });

  it('con los atajos de teclado desactivados, P no hace nada', () => {
    localStorage.setItem('paqtracker.atajosDesactivados', '1');
    const pedir = instalarApi();
    montarOperacion();
    fireEvent.keyDown(window, { key: 'p' });
    expect(pedir).not.toHaveBeenCalled();
  });

  it('sin la API del navegador, el módulo se amplía por CSS sobre la barra superior y Esc sale', () => {
    montarOperacion();
    fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    expect(modulo().className).toContain('fixed inset-0');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(modulo().className).not.toContain('fixed');
    expect(screen.getByRole('button', { name: 'Pantalla completa' })).toBeTruthy();
  });

  it('los controles del mapa no repiten ícono: malla completa, Solo mapa y pantalla completa se distinguen', () => {
    montarOperacion();
    const icono = (nombre: string) => screen.getByRole('button', { name: nombre }).querySelector('svg')!.getAttribute('class')!.split(' ').find((c) => c.startsWith('lucide-') && !c.startsWith('lucide-icon'));
    const iconos = ['Ver la malla completa', 'Solo mapa', 'Pantalla completa'].map(icono);
    expect(iconos).toEqual(['lucide-grid-3x3', 'lucide-focus', 'lucide-maximize-2']);
    expect(new Set(iconos).size).toBe(3);
  });

  it('la ayuda lista la tecla P', () => {
    montarOperacion();
    fireEvent.click(screen.getByRole('button', { name: 'Ayuda y atajos' }));
    const fila = screen.getByText('Pantalla completa (Esc para salir)').closest('tr')!;
    expect(fila.querySelector('kbd')!.textContent).toBe('P');
  });

  it('en pantalla completa, el diálogo de registrar avería se monta dentro del módulo ampliado', async () => {
    instalarApi();
    montarOperacion({ subvista: 'resumen' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Pantalla completa' }));
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Registrar avería' }));
    expect(modulo().contains(screen.getByRole('dialog'))).toBe(true);
  });
});
