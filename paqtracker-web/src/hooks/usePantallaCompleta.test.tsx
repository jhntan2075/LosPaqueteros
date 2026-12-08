// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCerrarConEscape } from './useCerrarConEscape';
import { usePantallaCompleta } from './usePantallaCompleta';

// La pantalla completa real se pide sobre el contenedor del módulo y se sincroniza con `fullscreenchange`: el
// navegador puede salir por su cuenta (Esc, F11). Sin la API, o si se rechaza, el contenedor se amplía por CSS.

let elementoAmpliado: Element | null = null;
const cambiarElementoAmpliado = (elemento: Element | null) => {
  elementoAmpliado = elemento;
  act(() => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};

const Prueba = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { activa, ampliadaPorCss, alternar } = usePantallaCompleta(ref);
  return (
    <div ref={ref} data-testid="modulo" data-css={ampliadaPorCss}>
      <button onClick={alternar}>alternar</button>
      <output>{activa ? 'activa' : 'inactiva'}</output>
    </div>
  );
};

const ConDialogo = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { activa, alternar } = usePantallaCompleta(ref);
  const [abierto, setAbierto] = useState(false);
  useCerrarConEscape(abierto, () => {
    cerrado();
    setAbierto(false);
  });
  return (
    <div ref={ref}>
      <button onClick={alternar}>alternar</button>
      <button onClick={() => setAbierto(true)}>abrir diálogo</button>
      <output>{activa ? 'activa' : 'inactiva'}</output>
    </div>
  );
};
const cerrado = vi.fn();

const instalarApi = (requestFullscreen: (this: HTMLElement) => Promise<void>) => {
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, writable: true, value: requestFullscreen });
  Object.defineProperty(document, 'exitFullscreen', {
    configurable: true,
    writable: true,
    value: vi.fn(async () => cambiarElementoAmpliado(null)),
  });
};

beforeEach(() => {
  elementoAmpliado = null;
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => elementoAmpliado });
  cerrado.mockClear();
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
  Reflect.deleteProperty(document, 'exitFullscreen');
});

describe('usePantallaCompleta · pantalla completa real', () => {
  it('pide la pantalla completa sobre el contenedor y queda activa cuando el navegador la concede', async () => {
    const pedir = vi.fn(async function (this: HTMLElement) {
      cambiarElementoAmpliado(this);
    });
    instalarApi(pedir);
    render(<Prueba />);
    await act(async () => {
      fireEvent.click(screen.getByText('alternar'));
    });
    expect(pedir.mock.contexts[0]).toBe(screen.getByTestId('modulo'));
    expect(screen.getByRole('status').textContent).toBe('activa');
    expect(screen.getByTestId('modulo').getAttribute('data-css')).toBe('false');
  });

  it('si el navegador sale por su cuenta (Esc, F11), vuelve a inactiva', async () => {
    instalarApi(async function (this: HTMLElement) {
      cambiarElementoAmpliado(this);
    });
    render(<Prueba />);
    await act(async () => {
      fireEvent.click(screen.getByText('alternar'));
    });
    cambiarElementoAmpliado(null);
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });

  it('estando activa, alternar sale de la pantalla completa', async () => {
    instalarApi(async function (this: HTMLElement) {
      cambiarElementoAmpliado(this);
    });
    render(<Prueba />);
    await act(async () => {
      fireEvent.click(screen.getByText('alternar'));
    });
    await act(async () => {
      fireEvent.click(screen.getByText('alternar'));
    });
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });

  it('una pantalla completa de otro elemento no cuenta como activa', () => {
    render(<Prueba />);
    cambiarElementoAmpliado(document.createElement('div'));
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });
});

describe('usePantallaCompleta · ampliado por CSS', () => {
  it('sin la API del navegador amplía por CSS; alternar otra vez lo quita', () => {
    render(<Prueba />);
    fireEvent.click(screen.getByText('alternar'));
    expect(screen.getByTestId('modulo').getAttribute('data-css')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('activa');
    fireEvent.click(screen.getByText('alternar'));
    expect(screen.getByTestId('modulo').getAttribute('data-css')).toBe('false');
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });

  it('si el navegador rechaza la petición, amplía por CSS sin error', async () => {
    instalarApi(async () => {
      throw new DOMException('denegado', 'NotAllowedError');
    });
    render(<Prueba />);
    await act(async () => {
      fireEvent.click(screen.getByText('alternar'));
    });
    expect(screen.getByTestId('modulo').getAttribute('data-css')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('activa');
  });

  it('Esc sale del ampliado', () => {
    render(<Prueba />);
    fireEvent.click(screen.getByText('alternar'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });

  it('con una capa abierta encima, el primer Esc es de la capa y no sale del ampliado', () => {
    render(<ConDialogo />);
    fireEvent.click(screen.getByText('alternar'));
    fireEvent.click(screen.getByText('abrir diálogo'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(cerrado).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe('activa');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('status').textContent).toBe('inactiva');
  });
});
