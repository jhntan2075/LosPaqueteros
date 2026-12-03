// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALTO_MAPA, ANCHO_MAPA, datosRubrica, objetoMapa, posicionEnPantalla, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { montarOperacion, renderConDatos } from '../../test/rubrica/montaje';
import { clienteApi } from '../../services/clienteApi';
import type { DatosOperacion } from '../../types/operacion';
import { GridMap, type GridMapHandle } from '../map/GridMap';
import { LeyendaMapa } from '../map/LeyendaMapa';
import { BarraInstrumentos } from './BarraInstrumentos';
import { PestanaEstado } from './PestanaEstado';

// Usabilidad de Operación: foco, bloqueos listados, peor almacén, cámara estable y leyenda completa.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  vi.spyOn(clienteApi, 'detallePedido').mockResolvedValue({ hitos: [] } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const nada = () => {};
const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });
/** Un clic de teclado o de ratón deja el foco en el control pulsado. */
const pulsar = (elemento: HTMLElement) => {
  act(() => elemento.focus());
  fireEvent.click(elemento);
};
/** Deja terminar las animaciones de la cámara. */
const asentar = () => act(() => new Promise<void>((listo) => setTimeout(listo, 450)));

describe('Foco al abrir y cerrar un detalle (WCAG 2.4.3)', () => {
  it('abrir lleva el foco al título del detalle y volver lo devuelve a la fila', () => {
    montarOperacion({ subvista: 'pedidos' });
    pulsar(boton('Ver detalle del pedido #1001'));
    expect(document.activeElement?.textContent).toBe('Pedido #1001');
    pulsar(boton('Volver a Pedidos'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Ver detalle del pedido #1001');
  });

  it('Esc cierra el detalle y devuelve el foco a la fila', () => {
    montarOperacion({ subvista: 'flota' });
    pulsar(boton('Ver detalle de A-01'));
    expect(document.activeElement?.textContent).toContain('A-01');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Ver detalle de A-01');
  });
});

describe('Estado · bloqueos activos', () => {
  const montar = (datos: DatosOperacion = datosRubrica()) => {
    const onCentrar = vi.fn();
    renderConDatos(<PestanaEstado foco={null} onElegir={nada} onSeleccionar={nada} onCentrar={onCentrar} onRegistrarAveria={nada} />, datos);
    return onCentrar;
  };
  const bloqueo = { id: 'BQ-7', idOriginal: 7, desde: { x: 10, y: 20 }, hasta: { x: 20, y: 20 }, fin: '14:30', rutasAfectadas: 0 };

  it('dice cuántos hay y, al desplegarlos, cada uno se ubica en el mapa', () => {
    const onCentrar = montar({ ...datosRubrica(), bloqueos: [bloqueo, { ...bloqueo, id: 'BQ-7.2', desde: { x: 20, y: 20 }, hasta: { x: 20, y: 30 } }] });
    const seccion = within(screen.getByRole('region', { name: 'Bloqueos activos' }));
    const plegar = seccion.getByRole('button', { name: /Bloqueos activos\s*1/ });
    expect(plegar.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(plegar);
    const fila = seccion.getByRole('button', { name: /Bloqueo \(10,20\)–\(20,30\).*hasta 14:30/ });
    fireEvent.click(fila);
    expect(onCentrar).toHaveBeenCalledWith({ x: 15, y: 25 });
  });

  it('sin alertas urgentes y con 1 o 2 bloqueos, nace desplegado para evitar un clic', () => {
    const onCentrar = montar({ ...datosRubrica(), flota: [], pedidos: {}, almacenes: [], bloqueos: [bloqueo] });
    const seccion = within(screen.getByRole('region', { name: 'Bloqueos activos' }));
    expect(seccion.getByRole('button', { name: /Bloqueos activos\s*1/ }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(seccion.getByRole('button', { name: /Bloqueo \(10,20\)–\(20,20\)/ }));
    expect(onCentrar).toHaveBeenCalledWith({ x: 15, y: 20 });
  });

  it('sin bloqueos no hay sección y no cuentan como urgentes', () => {
    montar({ ...datosRubrica(), bloqueos: [] });
    expect(screen.queryByRole('region', { name: 'Bloqueos activos' })).toBeNull();
  });
});

describe('Barra · el almacén más bajo', () => {
  const conStock = (uno: number, dos: number): DatosOperacion => {
    const datos = datosRubrica();
    const stock: Record<string, number> = { INTERMEDIO_1: uno, INTERMEDIO_2: dos };
    return { ...datos, almacenes: datos.almacenes.map((a) => (a.id in stock ? { ...a, stock: stock[a.id], capacidad: 100 } : a)) };
  };
  const almacenes = (datos: DatosOperacion) => {
    renderConDatos(<BarraInstrumentos forma="riel" activa={null} onSeleccionar={nada} />, datos);
    return screen.getByRole('tab', { name: /^Almacenes:/ });
  };

  it('si uno está peor que el conjunto, lo nombra con su porcentaje', () => {
    const pestana = almacenes(conStock(90, 10));
    expect(pestana.textContent).toContain('50 %');
    expect(pestana.textContent).toContain('Int. 2: 10 %');
    expect(pestana.getAttribute('aria-label')).toContain('el más bajo, Intermedio 2 con 10 %');
  });

  it('si todos están en el mismo nivel, no añade nada', () => {
    expect(almacenes(conStock(80, 70)).textContent).not.toContain('Int.');
  });
});

describe('Cámara estable', () => {
  const zoom = () => screen.getByText(/^\d+%$/).textContent;

  it('un clic en una fila resalta sin acercar el mapa', async () => {
    montarOperacion({ subvista: 'pedidos' });
    await asentar();
    expect(zoom()).toBe('100%');
    fireEvent.click(screen.getByRole('button', { name: /#1001.*paq\./ }));
    await asentar();
    expect(zoom()).toBe('100%');
  });

  it('con el mapa acercado, mostrar un punto fuera de la vista desplaza sin cambiar el zoom', async () => {
    const ref = createRef<GridMapHandle>();
    const { container } = renderConDatos(
      <GridMap ref={ref} unidades={[]} destinos={[]} bloqueos={[]} seleccion={null} riesgo={{ rojo: 0, ambar: 0 }} onSeleccionar={nada} onAbrirIncidencias={nada} acotada />,
    );
    for (let i = 0; i < 6; i++) {
      fireEvent.click(boton('Acercar'));
      await asentar();
    }
    const acercado = zoom();
    const intermedio = () => posicionEnPantalla(objetoMapa(container, 'almacen:INTERMEDIO_1')!);
    const dentro = () => intermedio().x >= 0 && intermedio().x <= ANCHO_MAPA && intermedio().y >= 0 && intermedio().y <= ALTO_MAPA;
    expect(dentro()).toBe(false);
    act(() => ref.current!.mostrar({ x: 12, y: 38 }));
    await asentar();
    expect(zoom()).toBe(acercado);
    expect(dentro()).toBe(true);
    const antes = intermedio();
    act(() => ref.current!.mostrar({ x: 12, y: 38 }));
    await asentar();
    expect(intermedio()).toEqual(antes);
  }, 15_000);
});

describe('Leyenda completa', () => {
  it('ninguna explicación se recorta', () => {
    render(<LeyendaMapa onCerrar={nada} />);
    const filas = [...screen.getByRole('region', { name: 'Capas y leyenda' }).querySelectorAll('li > span:last-child')];
    expect(filas.length).toBeGreaterThan(5);
    filas.forEach((fila) => expect(fila.className).not.toContain('truncate'));
  });
});
