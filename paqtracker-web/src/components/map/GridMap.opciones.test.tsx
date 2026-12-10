// @vitest-environment jsdom
import { createRef, useState } from 'react';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALTO_MAPA, ANCHO_MAPA, datosRubrica, objetoMapa, posicionEnPantalla, prepararEntornoMapa, prepararEntornoMapaDe } from '../../test/rubrica/escenario';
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

describe('GridMap · zoom de los botones y las teclas', () => {
  const destino = [{ pedido: '#1001', destino: { x: 35, y: 25 }, nivel: 'VERDE' as const, holgura: '8 h', unidad: 'A-01' }];
  const posicion = (contenedor: HTMLElement) => posicionEnPantalla(objetoMapa(contenedor, 'pedido:#1001')!);

  it('con el panel abierto acerca hacia el centro de lo que se ve, no del contenedor entero', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    const panel = 420;
    const { container } = renderConDatos(<GridMap {...base} destinos={destino} anchoPanelDerecho={panel} />);
    const antes = posicion(container);
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    const despues = posicion(container);
    // El punto fijo es el centro del área libre: lo que queda a la izquierda del panel.
    const centro = { x: (ANCHO_MAPA - panel) / 2, y: ALTO_MAPA / 2 };
    const factor = 1.25;
    expect(despues.x - centro.x).toBeCloseTo((antes.x - centro.x) * factor, 3);
    expect(despues.y - centro.y).toBeCloseTo((antes.y - centro.y) * factor, 3);
    vi.unstubAllGlobals();
  });
});

describe('GridMap · zoom al centrar en un objeto', () => {
  const sinAnimacion = () => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
  const porcentaje = () => screen.getByRole('button', { name: 'Ver la malla completa' }).parentElement!.textContent!.match(/(\d+)%/)![1];
  const centrar = (punto: { x: number; y: number }) => {
    sinAnimacion();
    const ref = createRef<GridMapHandle>();
    const vista = renderConDatos(<GridMap {...base} ref={ref} acotada />);
    act(() => {
      ref.current!.centrarEn(punto);
    });
    return vista;
  };

  it('acerca 1,8 veces la vista completa, igual en cualquier pantalla', () => {
    centrar({ x: 35, y: 25 });
    expect(porcentaje()).toBe('180');
  });

  it('un objeto junto al borde acerca solo lo que hace falta para centrarlo, con tope de 3 veces la vista completa', () => {
    centrar({ x: 3, y: 4 });
    expect(porcentaje()).toBe('300');
    vi.unstubAllGlobals();
  });

  it('un objeto a media distancia del borde acerca más de 1,8 veces pero menos que el tope', () => {
    centrar({ x: 12, y: 8 });
    const zoom = Number(porcentaje());
    expect(zoom).toBeGreaterThan(180);
    expect(zoom).toBeLessThanOrEqual(300);
    vi.unstubAllGlobals();
  });

  it('centrar de nuevo no baja el zoom que el usuario ya tenía', () => {
    sinAnimacion();
    const ref = createRef<GridMapHandle>();
    renderConDatos(<GridMap {...base} ref={ref} acotada />);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    const antes = Number(porcentaje());
    expect(antes).toBeGreaterThan(180);
    act(() => {
      ref.current!.centrarEn({ x: 20, y: 20 });
    });
    expect(Number(porcentaje())).toBe(antes);
    vi.unstubAllGlobals();
  });
});

describe('GridMap · tooltip', () => {
  // #1001 existe en el escenario de la rúbrica; se dibuja donde diga el destino de la prueba.
  const destinoEn = (y: number) => [{ pedido: '#1001', destino: { x: 35, y }, nivel: 'VERDE' as const, holgura: '8 h', unidad: 'A-01' }];
  const ladoDelTooltip = (y: number) => {
    const { container } = renderConDatos(<GridMap {...base} destinos={destinoEn(y)} acotada />);
    fireEvent.pointerMove(objetoMapa(container, 'pedido:#1001')!);
    return screen.getByRole('tooltip').getAttribute('data-lado');
  };

  it('en el borde superior del mapa se abre debajo del objeto, para no quedar bajo la franja', () => {
    expect(ladoDelTooltip(50)).toBe('abajo');
  });
  it('con espacio arriba se abre sobre el objeto', () => {
    expect(ladoDelTooltip(25)).toBe('arriba');
  });
});

describe('GridMap · opciones de Operación', () => {
  it('por defecto conserva los indicadores sobre el mapa (Simulación)', () => {
    renderConDatos(<GridMap {...base} />);
    expect(screen.getByRole('region', { name: 'Ocupación global' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /pedidos urgentes/ })).toBeTruthy();
  });
  it('indicadoresEnMapa=false deja solo el buscador arriba', () => {
    renderConDatos(<GridMap {...base} indicadoresEnMapa={false} />);
    expect(screen.queryByRole('region', { name: 'Ocupación global' })).toBeNull();
    expect(screen.queryByRole('button', { name: /pedidos urgentes/ })).toBeNull();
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
  it('tiempos flota como tarjeta bajo el buscador, por debajo de la fila para que la lista de resultados la cubra', () => {
    // Ancha: a la izquierda de la ciudad sobra sitio para la tarjeta.
    prepararEntornoMapaDe(1900, 800);
    const disposicion = vi.fn(() => <p>Relojes</p>);
    const { container } = renderConDatos(<GridMap {...base} tiempos={disposicion} />);
    expect(disposicion).toHaveBeenCalledWith('tarjeta');
    const tarjeta = screen.getByText('Relojes').parentElement!;
    expect(tarjeta.hasAttribute('data-sin-zoom')).toBe(true);
    expect(tarjeta.className).toContain('top-14');
    expect(tarjeta.className).toContain('z-[9]');
    // No va en la fila del buscador.
    expect(container.querySelector('.flex-wrap')!.contains(tarjeta)).toBe(false);
  });
  it('si los tiempos no caben junto a la ciudad, pasan a la fila de arriba y la ciudad baja para no quedar debajo', () => {
    const disposicion = vi.fn(() => <p>Relojes</p>);
    const { container } = renderConDatos(<GridMap {...base} acotada controlesAlMargen tiempos={disposicion} />);
    expect(disposicion).toHaveBeenLastCalledWith('fila');
    expect(container.querySelector('[data-tiempos-sobre-mapa]')).toBeNull();
    expect(container.querySelector('.flex-wrap')!.contains(screen.getByText('Relojes'))).toBe(true);
    // Ni el marco de la ciudad (28 px por fuera) queda bajo la fila (12 + 36 + aire).
    expect(Number(container.querySelector('rect[data-territorio]')!.getAttribute('y')) - 28).toBeGreaterThanOrEqual(56);
  });
  it('con onTiemposFuera, la pantalla se los lleva: el mapa avisa y no los dibuja', () => {
    const fuera = vi.fn();
    const disposicion = vi.fn(() => <p>Relojes</p>);
    renderConDatos(<GridMap {...base} acotada controlesAlMargen tiempos={disposicion} onTiemposFuera={fuera} />);
    expect(fuera).toHaveBeenLastCalledWith(true);
    expect(screen.queryByText('Relojes')).toBeNull();
    cleanup();
    prepararEntornoMapaDe(1900, 800);
    renderConDatos(<GridMap {...base} acotada controlesAlMargen tiempos={disposicion} onTiemposFuera={fuera} />);
    expect(fuera).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('Relojes')).toBeTruthy();
  });
  it('en celular los tiempos van en la fila del buscador, que queda como lupa para que quepan', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('639'), addEventListener() {}, removeEventListener() {} }));
    const disposicion = vi.fn(() => <p>Relojes</p>);
    const { container } = renderConDatos(<GridMap {...base} reservaControles tiempos={disposicion} />);
    expect(disposicion).toHaveBeenCalledWith('fila');
    expect(container.querySelector('.flex-wrap')!.contains(screen.getByText('Relojes'))).toBe(true);
    expect(screen.getByRole('combobox', { name: 'Buscar pedido o unidad en el mapa' }).closest('[title="Buscar en el mapa (/)"]')).toBeTruthy();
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
    expect(screen.getByRole('region', { name: 'Leyenda' })).toBeTruthy();
  });

  it('Leyenda y Filtros comparten ancho (Capas es más angosto), los tres con encabezado fijo, y Limpiar filtros está en el encabezado', () => {
    renderConDatos(<GridMap {...base} />);
    for (const [boton, region, ancho] of [['Capas', 'Capas', 'w-[176px]'], ['Leyenda', 'Leyenda', 'w-[256px]'], ['Filtros', 'Filtros del mapa', 'w-[256px]']]) {
      fireEvent.click(screen.getByRole('button', { name: boton }));
      const panel = screen.getByRole('region', { name: region });
      expect(panel.className).toContain(ancho);
      expect(panel.querySelector('header')!.className).toContain('sticky');
    }
    const encabezado = screen.getByRole('region', { name: 'Filtros del mapa' }).querySelector('header')!;
    expect(within(encabezado).getByRole('button', { name: 'Limpiar filtros' })).toBeTruthy();
  });

  it('la Leyenda se ordena en secciones abiertas que se pueden plegar', () => {
    renderConDatos(<GridMap {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Leyenda' }));
    const leyenda = screen.getByRole('region', { name: 'Leyenda' });
    const secciones = [...leyenda.querySelectorAll('details')];
    expect(secciones.map((d) => d.querySelector('summary')!.textContent)).toEqual(['Almacenes', 'Unidades', 'Averías y refrigerio', 'Destinos', 'Rutas y bloqueos', 'Semáforo']);
    expect(secciones.every((d) => d.open)).toBe(true);
  });

  it('Capas y Leyenda son paneles separados; ocultar una capa se nota en su píldora', () => {
    renderConDatos(<GridMap {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Leyenda' }));
    expect(screen.getByRole('region', { name: 'Leyenda' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Capas' }));
    // Abrir uno cierra el otro.
    expect(screen.queryByRole('region', { name: 'Leyenda' })).toBeNull();
    const capas = screen.getByRole('region', { name: 'Capas' });
    expect(capas.textContent).not.toContain('Tramo recorrido');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Rutas' }));
    expect(screen.getByRole('button', { name: 'Capas, 1 oculta' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar todas' }));
    expect(screen.getByRole('button', { name: 'Capas' })).toBeTruthy();
  });

  it('la escala tiene la misma forma de píldora que Filtros', () => {
    const { container } = renderConDatos(<GridMap {...base} />);
    expect(container.querySelector('[data-escala]')!.className).toContain('rounded-full');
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
  it('con acotada las coordenadas van cada 10 km en el marco: x de 0 a 70 abajo e y de 0 a 50 a la izquierda', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    const valores = (atributo: string) => [...container.querySelectorAll(`[${atributo}]`)].map((t) => Number(t.getAttribute(atributo)));
    expect(valores('data-coordenada-x')).toEqual([0, 10, 20, 30, 40, 50, 60, 70]);
    expect(valores('data-coordenada-y')).toEqual(expect.arrayContaining([0, 10, 20, 30, 40]));
    expect(container.querySelector('[data-coordenada-x="70"]')!.textContent).toBe('70 km');
    const territorio = container.querySelector('[data-territorio]')!;
    const fondo = Number(territorio.getAttribute('y')) + Number(territorio.getAttribute('height'));
    container.querySelectorAll('[data-coordenada-x]').forEach((t) => expect(Number(t.getAttribute('y'))).toBeGreaterThan(fondo));
  });

  it('con Filtros abierto la ciudad se corre a la derecha del panel y al cerrarlo vuelve a su lugar', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    const { container } = renderConDatos(<GridMap {...base} acotada controlesAlMargen />);
    const izquierda = () => Number(container.querySelector('rect[data-territorio]')!.getAttribute('x'));
    const antes = izquierda();
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    // 256 del panel más 12 de borde y 12 de aire.
    expect(izquierda()).toBeGreaterThanOrEqual(280);
    const panel = container.querySelector('[data-paneles-izquierdos]') as HTMLElement;
    expect(Number.parseFloat(panel.style.maxHeight)).toBeLessThan(ALTO_MAPA);
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(izquierda()).toBeCloseTo(antes, 3);
    vi.unstubAllGlobals();
  });
  it('con los controles al margen, el "50 km" de arriba se dibuja junto al borde, a la derecha del buscador', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada controlesAlMargen indicadoresEnMapa={false} />);
    const rotulo = container.querySelector('[data-coordenada-y="50"]');
    expect(rotulo?.textContent).toBe('50 km');
    // Controles compactos en 1200 × 800: el buscador es una lupa de 56 px.
    expect(Number(rotulo!.getAttribute('x'))).toBeGreaterThanOrEqual(60);
    expect(rotulo!.getAttribute('text-anchor')).toBe('start');
  });
  it('con margen amplio (1400 × 800) el "50 km" va afuera, a la izquierda del borde como los demás: el buscador es una lupa', () => {
    prepararEntornoMapaDe(1400, 800);
    const { container } = renderConDatos(<GridMap {...base} acotada controlesAlMargen indicadoresEnMapa={false} />);
    const rotulo = container.querySelector('[data-coordenada-y="50"]')!;
    const borde = Number(container.querySelector('rect[data-territorio]')!.getAttribute('x'));
    expect(rotulo.getAttribute('text-anchor')).toBe('end');
    expect(Number(rotulo.getAttribute('x'))).toBe(borde - 7);
    expect(Number(rotulo.getAttribute('x'))).toBe(Number(container.querySelector('[data-coordenada-y="40"]')!.getAttribute('x')));
    // La lupa no tapa la esquina: se abre recién al pasar el mouse o al enfocarla.
    expect(screen.getByRole('search').hasAttribute('data-plegable')).toBe(true);
    prepararEntornoMapa();
  });
  it('con los indicadores en la franja de arriba, el rótulo que cae en ella no se dibuja', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    expect(container.querySelector('[data-coordenada-y="50"]')).toBeNull();
  });
  it('en celular los paneles quedan encima del mapa y la ciudad no se mueve', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada controlesAlMargen reservaControles />);
    const izquierda = () => Number(container.querySelector('rect[data-territorio]')!.getAttribute('x'));
    const antes = izquierda();
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(izquierda()).toBe(antes);
  });

  const cuadricula = (contenedor: HTMLElement) =>
    [...contenedor.querySelectorAll('svg.absolute > line[stroke="#E2E8F0"]')].map((linea) =>
      ['x1', 'y1', 'x2', 'y2'].map((atributo) => Number(linea.getAttribute(atributo))),
    );
  it('con acotada solo se dibuja el territorio 70 × 50: con borde, y la cuadrícula no sale de él', () => {
    const { container } = renderConDatos(<GridMap {...base} destinos={esquinas} acotada />);
    // (0,0) es el extremo inferior izquierdo de la ciudad y (70,50) el superior derecho.
    const [suroeste, noreste] = esquinas.map(({ pedido }) => posicionEnPantalla(objetoMapa(container, `pedido:${pedido}`)!));
    const origen = { x: suroeste.x, y: noreste.y };
    const fin = { x: noreste.x, y: suroeste.y };
    const territorio = container.querySelector('rect[data-territorio]')!;
    const medida = (atributo: string) => Number(territorio.getAttribute(atributo));
    expect(medida('x')).toBeCloseTo(origen.x, 1);
    expect(medida('y')).toBeCloseTo(origen.y, 1);
    expect(medida('x') + medida('width')).toBeCloseTo(fin.x, 1);
    expect(medida('y') + medida('height')).toBeCloseTo(fin.y, 1);
    expect(territorio.getAttribute('class')).toContain('stroke-borde-mapa');
    const lineas = cuadricula(container);
    expect(lineas.length).toBeGreaterThan(10);
    for (const [x1, y1, x2, y2] of lineas) {
      expect(Math.min(x1, x2)).toBeGreaterThanOrEqual(origen.x - 0.1);
      expect(Math.max(x1, x2)).toBeLessThanOrEqual(fin.x + 0.1);
      expect(Math.min(y1, y2)).toBeGreaterThanOrEqual(origen.y - 0.1);
      expect(Math.max(y1, y2)).toBeLessThanOrEqual(fin.y + 0.1);
    }
  });
  it('sin acotada la cuadrícula sigue llenando todo el lienzo y no hay borde de territorio', () => {
    const { container } = renderConDatos(<GridMap {...base} />);
    expect(container.querySelector('rect[data-territorio]')).toBeNull();
    const verticales = cuadricula(container).filter(([x1, , x2]) => x1 === x2);
    expect(verticales.every(([, y1, , y2]) => y1 === 0 && y2 === ALTO_MAPA)).toBe(true);
    // Simulación conserva su cuadrícula: el color de las calles es solo del mapa acotado.
    expect(container.querySelector('line.stroke-calle-mapa')).toBeNull();
  });
  it('sin acotada conserva los rótulos de los ejes', () => {
    const { container } = renderConDatos(<GridMap {...base} />);
    expect(rotulos(container)).toContain('70k');
  });
  it('con el cursor fuera del mapa no hay nada en la esquina inferior derecha', () => {
    renderConDatos(<GridMap {...base} mostrarCoordenadas />);
    expect(screen.queryByRole('status', { name: 'Nodo bajo el cursor' })).toBeNull();
  });
});

/** Un mapa del tamaño pedido en lugar del que trae el entorno de prueba. */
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

describe('GridMap · rótulos en un mapa angosto', () => {
  const rotulo = (contenedor: HTMLElement) => objetoMapa(contenedor, 'almacen:INTERMEDIO_2')!.querySelector('text')!;
  it('si el nombre de un almacén no cabe a la derecha, se escribe a la izquierda', () => {
    mapaDe(390, 279);
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    expect(rotulo(container).getAttribute('text-anchor')).toBe('end');
    expect(rotulo(container).getAttribute('x')).toBe('-18');
  });
  it('con espacio queda a la derecha', () => {
    const { container } = renderConDatos(<GridMap {...base} acotada />);
    expect(rotulo(container).getAttribute('x')).toBe('18');
    expect(rotulo(container).getAttribute('text-anchor')).toBeNull();
  });
});

describe('GridMap · rótulo de las unidades del borde derecho', () => {
  const base1 = datosRubrica().flota.find((u) => u.estado === 'EN_RUTA')!;
  const enX = (x: number, extra: object = {}) => ({ ...base1, posicion: { x, y: 20 }, paradas: [], ruta: [], ...extra });
  // El recuadro real de Operación a 1536 × 730: la ciudad con 28 px de marco.
  beforeEach(() => mapaDe(927, 678));
  const textos = (contenedor: HTMLElement) => [...objetoMapa(contenedor, `vehiculo:${base1.codigo}`)!.querySelectorAll('text')];
  const averia = { tipo: 1 as const, desde: new Date('2026-03-03T08:00:00'), vuelve: new Date('2026-03-03T10:00:00') };

  it('si no cabe a la derecha, el código se escribe a la izquierda', () => {
    const { container } = renderConDatos(<GridMap {...base} unidades={[enX(70)]} acotada />);
    const [codigo] = textos(container);
    expect(codigo.getAttribute('text-anchor')).toBe('end');
    expect(Number(codigo.getAttribute('x'))).toBeLessThan(0);
  });
  it('una averiada del borde derecho también se escribe a la izquierda', () => {
    const { container } = renderConDatos(<GridMap {...base} unidades={[enX(70, { estado: 'AVERIADA', averia })]} acotada />);
    const rotulos = textos(container).filter((t) => !t.closest('[data-averia]'));
    expect(rotulos.length).toBe(1);
    for (const rotulo of rotulos) {
      expect(rotulo.getAttribute('text-anchor')).toBe('end');
      expect(Number(rotulo.getAttribute('x'))).toBeLessThan(0);
    }
  });
  it('lejos del borde queda a la derecha', () => {
    const { container } = renderConDatos(<GridMap {...base} unidades={[enX(35)]} acotada />);
    const [carga] = textos(container);
    expect(carga.getAttribute('text-anchor')).toBeNull();
    expect(Number(carga.getAttribute('x'))).toBeGreaterThan(0);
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

describe('GridMap · objetos del mapa con el teclado', () => {
  const destinos = [
    { pedido: '#1001', destino: { x: 35, y: 25 }, nivel: 'VERDE' as const, holgura: '8 h', unidad: 'A-01' },
    { pedido: '#1002', destino: { x: 20, y: 10 }, nivel: 'ROJO' as const, holgura: '1 h', unidad: 'A-01' },
  ];
  const mapa = () => screen.getByRole('region', { name: /^Mapa de la malla/ });
  const conModo = (onSeleccionar = vi.fn()) => {
    const vista = renderConDatos(<GridMap {...base} destinos={destinos} onSeleccionar={onSeleccionar} />);
    return { ...vista, onSeleccionar };
  };

  it('sin activarlo, los objetos no son puntos de tabulación', () => {
    const { container } = conModo();
    expect(container.querySelector('[data-objeto][tabindex]')).toBeNull();
  });

  it('Intro en el mapa enfocado vuelve cada objeto un botón con nombre y estado', () => {
    const { container } = conModo();
    mapa().focus();
    fireEvent.keyDown(mapa(), { key: 'Enter' });
    const pedido = objetoMapa(container, 'pedido:#1001')!;
    expect(pedido.getAttribute('tabindex')).toBe('0');
    expect(pedido.getAttribute('role')).toBe('button');
    expect(pedido.getAttribute('aria-label')).toMatch(/^Pedido #1001\./);
  });

  it('Intro o Espacio sobre un objeto lo selecciona', () => {
    const { container, onSeleccionar } = conModo();
    fireEvent.keyDown(mapa(), { key: 'Enter' });
    fireEvent.keyDown(objetoMapa(container, 'pedido:#1002')!, { key: 'Enter' });
    fireEvent.keyDown(objetoMapa(container, 'pedido:#1001')!, { key: ' ' });
    expect(onSeleccionar).toHaveBeenNthCalledWith(1, { tipo: 'pedido', codigo: '#1002' });
    expect(onSeleccionar).toHaveBeenNthCalledWith(2, { tipo: 'pedido', codigo: '#1001' });
  });

  it('al enfocar un objeto se muestra su tooltip', () => {
    const { container } = conModo();
    fireEvent.keyDown(mapa(), { key: 'Enter' });
    fireEvent.focus(objetoMapa(container, 'pedido:#1001')!);
    expect(screen.getByRole('tooltip').textContent).toMatch(/Pedido #1001/);
  });

  it('Esc sale del modo y devuelve el foco al mapa', () => {
    const { container } = conModo();
    mapa().focus();
    fireEvent.keyDown(mapa(), { key: 'Enter' });
    const pedido = objetoMapa(container, 'pedido:#1001')!;
    act(() => (pedido as unknown as HTMLElement).focus());
    fireEvent.keyDown(pedido, { key: 'Escape' });
    expect(objetoMapa(container, 'pedido:#1001')!.hasAttribute('tabindex')).toBe(false);
    expect(document.activeElement).toBe(mapa());
  });

  it('al sacar el foco del mapa el modo se apaga', () => {
    const { container } = conModo();
    mapa().focus();
    fireEvent.keyDown(mapa(), { key: 'Enter' });
    fireEvent.blur(mapa(), { relatedTarget: document.body });
    expect(objetoMapa(container, 'pedido:#1001')!.hasAttribute('tabindex')).toBe(false);
  });
});
