// @vitest-environment jsdom
import { createRef, useState } from 'react';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALTO_MAPA, ANCHO_MAPA, datosRubrica, objetoMapa, posicionEnPantalla, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { GridMap, type GridMapHandle } from './GridMap';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';

beforeEach(() => {
  prepararEntornoMapa();
  try {
    localStorage.clear();
  } catch {
    // Sin almacenamiento: no hay nada que limpiar.
  }
});
afterEach(cleanup);

const base = {
  unidades: [],
  destinos: [],
  bloqueos: [],
  seleccion: null,
  riesgo: { rojo: 0, ambar: 0 },
  onSeleccionar: () => {},
  onAbrirIncidencias: () => {},
};

describe('GridMap · opciones de Operación', () => {
  it('por defecto conserva los indicadores sobre el mapa (Simulación)', () => {
    renderConDatos(<GridMap {...base} />);
    expect(screen.getByRole('region', { name: 'Ocupación global' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /pedidos críticos/ })).toBeTruthy();
  });
  it('indicadoresEnMapa=false deja solo el buscador arriba', () => {
    renderConDatos(<GridMap {...base} indicadoresEnMapa={false} />);
    expect(screen.queryByRole('region', { name: 'Ocupación global' })).toBeNull();
    expect(screen.queryByRole('button', { name: /pedidos críticos/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /averiadas/ })).toBeNull();
    expect(screen.getByLabelText('Buscar pedido o unidad en el mapa')).toBeTruthy();
  });
  it('mostrarCoordenadas indica el nodo bajo el cursor', () => {
    const { container } = renderConDatos(<GridMap {...base} mostrarCoordenadas />);
    const mapa = container.querySelector('.cursor-grab')!;
    fireEvent.pointerEnter(mapa);
    fireEvent.pointerMove(mapa, { clientX: 200, clientY: 200 });
    expect(screen.getByRole('status', { name: 'Nodo bajo el cursor' }).textContent).toMatch(/^x -?\d+ · y -?\d+ km$/);
  });
  it('sin mostrarCoordenadas no hay indicador del nodo', () => {
    const { container } = renderConDatos(<GridMap {...base} />);
    const mapa = container.querySelector('.cursor-grab')!;
    fireEvent.pointerEnter(mapa);
    fireEvent.pointerMove(mapa, { clientX: 200, clientY: 200 });
    expect(screen.queryByRole('status', { name: 'Nodo bajo el cursor' })).toBeNull();
  });
  it('controlesExtra se suma a la pila de zoom', () => {
    renderConDatos(<GridMap {...base} controlesExtra={<button type="button">Extra</button>} />);
    expect(screen.getByRole('button', { name: 'Ver la malla completa' }).parentElement!.contains(screen.getByRole('button', { name: 'Extra' }))).toBe(true);
  });
  it('onVistaMovida avisa al acercar con el botón, pero no al centrar por código', () => {
    const onVistaMovida = vi.fn();
    const ref = createRef<GridMapHandle>();
    renderConDatos(<GridMap {...base} ref={ref} onVistaMovida={onVistaMovida} />);
    act(() => {
      ref.current!.centrarEn({ x: 10, y: 10 });
    });
    expect(onVistaMovida).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    expect(onVistaMovida).toHaveBeenCalledTimes(1);
  });
  it('onVistaMovida avisa con la rueda, las teclas y Ver la malla completa', () => {
    const onVistaMovida = vi.fn();
    const { container } = renderConDatos(<GridMap {...base} onVistaMovida={onVistaMovida} />);
    const mapa = container.querySelector('.cursor-grab')!;
    fireEvent.wheel(mapa, { deltaY: -100, clientX: 200, clientY: 200 });
    expect(onVistaMovida).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(mapa, { key: 'ArrowLeft' });
    expect(onVistaMovida).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(mapa, { key: '+' });
    fireEvent.keyDown(mapa, { key: '0' });
    expect(onVistaMovida).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la malla completa' }));
    expect(onVistaMovida).toHaveBeenCalledTimes(5);
  });
  it('onVistaMovida avisa solo cuando el arrastre supera la tolerancia', () => {
    const onVistaMovida = vi.fn();
    const { container } = renderConDatos(<GridMap {...base} onVistaMovida={onVistaMovida} />);
    const mapa = container.querySelector('.cursor-grab')!;
    fireEvent.pointerDown(mapa, { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(mapa, { clientX: 102, clientY: 100, pointerId: 1 });
    expect(onVistaMovida).not.toHaveBeenCalled();
    fireEvent.pointerMove(mapa, { clientX: 140, clientY: 100, pointerId: 1 });
    expect(onVistaMovida).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(mapa, { clientX: 150, clientY: 100, pointerId: 1 });
    expect(onVistaMovida).toHaveBeenCalledTimes(1);
  });
  it('el handle enfoca el buscador y alterna la leyenda', () => {
    const ref = createRef<GridMapHandle>();
    renderConDatos(<GridMap {...base} ref={ref} />);
    act(() => ref.current!.enfocarBuscador());
    expect(document.activeElement).toBe(screen.getByLabelText('Buscar pedido o unidad en el mapa'));
    act(() => ref.current!.alternarLeyenda());
    expect(screen.getByRole('region', { name: 'Capas y leyenda' })).toBeTruthy();
  });
});

describe('GridMap · encuadre acotado', () => {
  const esquinas = [
    { pedido: '#1', destino: { x: 0, y: 0 }, nivel: 'VERDE' as const, holgura: '1 h', unidad: 'A-01' },
    { pedido: '#2', destino: { x: 70, y: 50 }, nivel: 'VERDE' as const, holgura: '1 h', unidad: 'A-01' },
  ];
  const rotulos = (contenedor: HTMLElement) => contenedor.querySelector('svg.absolute')!.textContent ?? '';

  it('con acotada no hay rótulos de ejes y los objetos de las esquinas quedan a 28 px o más de los bordes', () => {
    const { container } = renderConDatos(<GridMap {...base} destinos={esquinas} acotada />);
    expect(rotulos(container)).not.toMatch(/\d+k/);
    for (const { pedido } of esquinas) {
      const { x, y } = posicionEnPantalla(objetoMapa(container, `pedido:${pedido}`)!);
      expect(x).toBeGreaterThanOrEqual(27.5);
      expect(x).toBeLessThanOrEqual(ANCHO_MAPA - 27.5);
      expect(y).toBeGreaterThanOrEqual(27.5);
      expect(y).toBeLessThanOrEqual(ALTO_MAPA - 27.5);
    }
  });
  it('sin acotada conserva los rótulos de los ejes', () => {
    const { container } = renderConDatos(<GridMap {...base} />);
    expect(rotulos(container)).toContain('70k');
  });
  it('pie se dibuja aunque el cursor no esté sobre el mapa', () => {
    renderConDatos(<GridMap {...base} mostrarCoordenadas pie={<span>v1.2.3</span>} />);
    expect(screen.getByText('v1.2.3')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Nodo bajo el cursor' })).toBeNull();
  });
});

describe('GridMap · rótulos en un mapa angosto', () => {
  const rotulo = (contenedor: HTMLElement) => objetoMapa(contenedor, 'almacen:INTERMEDIO_2')!.querySelector('text')!;
  const mapaDe = (ancho: number, alto: number) =>
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly alCambiar: ResizeObserverCallback;
        constructor(alCambiar: ResizeObserverCallback) {
          this.alCambiar = alCambiar;
        }
        observe(elemento: Element) {
          this.alCambiar([{ target: elemento, contentRect: { width: ancho, height: alto } } as unknown as ResizeObserverEntry], this as never);
        }
        unobserve() {}
        disconnect() {}
      },
    );

  it('si el nombre de un almacén no cabe a la derecha, se escribe a la izquierda', () => {
    mapaDe(390, 279);
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    expect(rotulo(container).getAttribute('text-anchor')).toBe('end');
    expect(rotulo(container).getAttribute('x')).toBe('-24');
  });
  it('con espacio queda a la derecha', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    expect(rotulo(container).getAttribute('x')).toBe('24');
    expect(rotulo(container).getAttribute('text-anchor')).toBeNull();
  });
});

describe('GridMap · resaltado de un total', () => {
  const datos = datosRubrica();
  const mapa = {
    ...base,
    unidades: datos.flota,
    destinos: datos.flota.flatMap((u) =>
      u.paradas.map((p) => ({ pedido: p.pedido, destino: p.destino, nivel: p.nivel, holgura: p.holgura, unidad: u.codigo })),
    ),
  };
  const opacidad = (contenedor: HTMLElement, id: string) => objetoMapa(contenedor, id)!.getAttribute('opacity');
  const foco = { unidades: new Set(['M-01']), pedidos: new Set(['#1002']) };

  it('atenúa lo que no cuenta el total y deja lo que sí', () => {
    const { container } = renderConDatos(<GridMap {...mapa} foco={foco} />);
    expect(opacidad(container, 'vehiculo:M-01')).toBeNull();
    expect(opacidad(container, 'pedido:#1002')).toBeNull();
    expect(opacidad(container, 'vehiculo:A-01')).toBe('0.2');
    expect(opacidad(container, 'pedido:#1001')).toBe('0.2');
    expect(opacidad(container, 'almacen:CENTRAL')).toBe('0.2');
  });
  it('el objeto seleccionado nunca se atenúa', () => {
    const { container } = renderConDatos(<GridMap {...mapa} foco={foco} seleccion={{ tipo: 'vehiculo', codigo: 'A-01' }} />);
    expect(opacidad(container, 'vehiculo:A-01')).toBeNull();
    expect(opacidad(container, 'pedido:#1001')).toBe('0.2');
  });
  it('sin foco no atenúa nada', () => {
    const { container } = renderConDatos(<GridMap {...mapa} />);
    expect(container.querySelectorAll('[data-objeto][opacity]')).toHaveLength(0);
  });
});

describe('GridMap · Esc sin choques', () => {
  it('Esc en el buscador con las sugerencias abiertas solo las cierra y deja abierto el panel de Filtros', () => {
    renderConDatos(<GridMap {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(screen.getByRole('region', { name: 'Filtros del mapa' })).toBeTruthy();
    const entrada = screen.getByRole('combobox', { name: 'Buscar pedido o unidad en el mapa' });
    entrada.focus();
    fireEvent.change(entrada, { target: { value: 'cen' } });
    expect(entrada.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(entrada, { key: 'Escape' });
    expect(entrada.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('region', { name: 'Filtros del mapa' })).toBeTruthy();
    // Un segundo Esc, ya sin sugerencias, sí cierra el panel.
    fireEvent.keyDown(entrada, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Filtros del mapa' })).toBeNull();
  });

  it('con Filtros abierto y una capa que se abre después (un diálogo), Esc cierra solo la de arriba y luego Filtros', () => {
    function MapaConDialogo() {
      const [dialogo, setDialogo] = useState(false);
      useCerrarConEscape(dialogo, () => setDialogo(false));
      return (
        <>
          <GridMap {...base} />
          <button type="button" onClick={() => setDialogo(true)}>
            Abrir diálogo
          </button>
          {dialogo && <div role="dialog" aria-label="Diálogo de prueba" />}
        </>
      );
    }
    renderConDatos(<MapaConDialogo />);
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir diálogo' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Diálogo de prueba' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Filtros del mapa' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Filtros del mapa' })).toBeNull();
  });
});
