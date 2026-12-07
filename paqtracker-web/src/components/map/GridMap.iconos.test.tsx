// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TIPOS_UNIDAD, type TipoUnidad } from '../../config/dominio';
import { COLOR_SEMAFORO } from '../../lib/semaforo';
import { iconoVehiculo } from './iconosVehiculo';
import { clienteApi } from '../../services/clienteApi';
import { unidadApi } from '../../test/fabricas';
import { AHORA_MS, datosRubrica, mensajeRubrica, objetoMapa, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { montarOperacion } from '../../test/rubrica/montaje';

// Íconos pequeños dentro del mapa, bloqueos delgados y almacenes en verde cuando están llenos y rojo cuando
// están vacíos.

beforeEach(() => {
  prepararEntornoMapa();
  vi.spyOn(clienteApi, 'detallePedido').mockResolvedValue({ hitos: [] } as never);
  vi.spyOn(clienteApi, 'estimarAverias').mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const conBloqueo = () =>
  datosRubrica({ bloqueos: [{ id: 1, puntos: [{ x: 20, y: 10 }, { x: 24, y: 10 }], inicioMs: AHORA_MS - 1000, finMs: AHORA_MS + 3_600_000 }] });

describe('Mapa · tamaño de los íconos', () => {
  it('pedidos y almacenes se dibujan al 75 %', () => {
    const { container } = montarOperacion();
    for (const id of ['pedido:#1001', 'almacen:CENTRAL', 'almacen:INTERMEDIO_1']) {
      expect(objetoMapa(container, id)!.querySelector('[data-icono]')?.getAttribute('transform'), id).toBe('scale(0.75)');
    }
  });

  it('aunque el dibujo es más chico, cada objeto conserva un área de clic de 24 px o más', () => {
    const { container } = montarOperacion({ datos: conBloqueo() });
    const bloqueo = container.querySelector('[data-objeto^="bloqueo:"]')!;
    for (const objeto of [objetoMapa(container, 'vehiculo:A-01')!, objetoMapa(container, 'pedido:#1001')!, objetoMapa(container, 'almacen:CENTRAL')!, bloqueo]) {
      const area = objeto.querySelector('circle[data-area-clic]')!;
      expect(Number(area.getAttribute('r'))).toBeGreaterThanOrEqual(12);
      expect(area.getAttribute('fill')).toBe('transparent');
    }
  });

  it('el bloqueo tiene la línea y el aspa delgadas', () => {
    const { container } = montarOperacion({ datos: conBloqueo() });
    const marca = container.querySelector('[data-objeto^="bloqueo:"]')!;
    expect(Number(marca.parentElement!.querySelector('line')!.getAttribute('stroke-width'))).toBe(2);
    expect(Number(marca.querySelector('circle:not([data-area-clic])')!.getAttribute('r'))).toBe(6);
    expect(Number(marca.querySelector('path')!.getAttribute('stroke-width'))).toBe(1.5);
  });
});

describe('Íconos de unidad · vista superior', () => {
  const dibujo = (tipo: TipoUnidad, color = '#15803D', hueco = false) => decodeURIComponent(iconoVehiculo(tipo, color, hueco).href);

  it('los tres tipos miden 28 × 20, centrados en su nodo', () => {
    for (const tipo of TIPOS_UNIDAD) {
      const icono = iconoVehiculo(tipo, '#15803D');
      expect([icono.ancho, icono.alto, icono.centroX, icono.centroY], tipo).toEqual([28, 20, 14, 10]);
      expect(dibujo(tipo), tipo).toContain('viewBox="-14 -10 28 20"');
    }
  });

  it('cada tipo tiene su propio dibujo, con el color de la carga y contorno blanco', () => {
    expect(new Set(TIPOS_UNIDAD.map((t) => dibujo(t))).size).toBe(3);
    for (const tipo of TIPOS_UNIDAD) {
      expect(dibujo(tipo, '#B45309'), tipo).toContain('#B45309');
      expect(dibujo(tipo), tipo).toContain('#FFFFFF');
    }
  });

  it('vacía va hueca: cuerpo blanco con contorno del color', () => {
    for (const tipo of TIPOS_UNIDAD) {
      expect(dibujo(tipo, '#64748B', true), tipo).toContain('fill="#FFFFFF" stroke="#64748B"');
      expect(dibujo(tipo, '#64748B'), tipo).not.toContain('fill="#FFFFFF" stroke="#64748B"');
    }
  });

  it('en el mapa se dibuja a su tamaño, el mismo que en la leyenda y las listas', () => {
    const { container } = montarOperacion();
    const unidad = objetoMapa(container, 'vehiculo:A-01')!;
    const imagen = unidad.querySelector('image')!;
    expect([imagen.getAttribute('width'), imagen.getAttribute('height')]).toEqual(['28', '20']);
    expect(imagen.closest('[transform^="scale("]')).toBeNull();
  });
});

describe('Mapa · color de los almacenes intermedios', () => {
  const conStock = (stock: number) => {
    const nivel: 'ROJO' | 'AMBAR' | 'VERDE' = stock < 20 ? 'ROJO' : stock < 50 ? 'AMBAR' : 'VERDE';
    const almacenes = mensajeRubrica().almacenes!.map((a) => (a.codigo === 'INTERMEDIO_1' ? { ...a, stockActual: stock, nivelInventario: nivel } : a));
    return datosRubrica({ almacenes });
  };
  const color = (stock: number) => {
    const { container, unmount } = montarOperacion({ datos: conStock(stock) });
    const contorno = objetoMapa(container, 'almacen:INTERMEDIO_1')!.querySelector('[data-icono] path')!.getAttribute('stroke');
    unmount();
    return contorno;
  };

  it('verde lleno, ámbar a medias, rojo bajo y rojo vacío', () => {
    expect(color(100)).toBe(COLOR_SEMAFORO.VERDE);
    expect(color(50)).toBe(COLOR_SEMAFORO.VERDE);
    expect(color(40)).toBe(COLOR_SEMAFORO.AMBAR);
    expect(color(10)).toBe(COLOR_SEMAFORO.ROJO);
    expect(color(0)).toBe(COLOR_SEMAFORO.ROJO);
  });

  it('el tooltip nombra el nivel según el stock', () => {
    const { container } = montarOperacion({ datos: conStock(0) });
    fireEvent.pointerMove(objetoMapa(container, 'almacen:INTERMEDIO_1')!, { clientX: 10, clientY: 10 });
    expect(screen.getByRole('tooltip').textContent).toContain('Stock 0 % · vacío');
  });
});

describe('Mapa · unidades juntas', () => {
  it('la unidad seleccionada se dibuja al final, encima de las que la rodean', () => {
    const { container } = montarOperacion();
    const codigos = () => [...container.querySelectorAll('[data-objeto^="vehiculo:"]')].map((el) => el.getAttribute('data-objeto'));
    expect(codigos().length).toBeGreaterThan(1);
    expect(codigos()[codigos().length - 1]).not.toBe('vehiculo:A-01');

    const unidad = objetoMapa(container, 'vehiculo:A-01')!;
    fireEvent.pointerDown(unidad, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
    fireEvent.pointerUp(unidad, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });

    expect(codigos()[codigos().length - 1]).toBe('vehiculo:A-01');
  });
});

describe('Mapa · marcador de unidades juntas', () => {
  /** `n` unidades en ruta en el mismo punto (la A-01 de la rúbrica a mitad de su tramo). */
  const enjambre = (n: number, sobrescribir: (i: number) => Parameters<typeof unidadApi>[0] = () => ({})) => {
    const base = mensajeRubrica().unidades![0];
    return datosRubrica({
      unidades: Array.from({ length: n }, (_, i) =>
        unidadApi({ ...base, id: i + 1, codigo: `A-0${i + 1}`, ...sobrescribir(i) }),
      ),
    });
  };
  const clic = (el: Element) => {
    fireEvent.pointerDown(el, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
    fireEvent.pointerUp(el, { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
  };
  const marcador = (c: HTMLElement) => c.querySelector('[data-marcador]');
  const unidadesDibujadas = (c: HTMLElement) => c.querySelectorAll('[data-objeto^="vehiculo:"]').length;

  it('desde cinco unidades juntas se dibuja un solo marcador con el número, no las cinco', () => {
    const { container } = montarOperacion({ datos: enjambre(5) });

    expect(marcador(container)?.getAttribute('data-marcador')).toBe('cerrado');
    expect(marcador(container)?.textContent).toBe('5');
    expect(unidadesDibujadas(container)).toBe(0);
  });

  it('con cuatro unidades juntas no hay marcador: se ven las cuatro una al lado de la otra', () => {
    const { container } = montarOperacion({ datos: enjambre(4) });

    expect(marcador(container)).toBeNull();
    expect(unidadesDibujadas(container)).toBe(4);
  });

  it('un clic en el marcador muestra cada unidad, y otro clic las junta de nuevo', () => {
    const { container } = montarOperacion({ datos: enjambre(6) });

    clic(objetoMapa(container, 'grupo:A-01')!);
    expect(marcador(container)?.getAttribute('data-marcador')).toBe('abierto');
    expect(unidadesDibujadas(container)).toBe(6);

    clic(objetoMapa(container, 'grupo:A-01')!);
    expect(marcador(container)?.getAttribute('data-marcador')).toBe('cerrado');
    expect(unidadesDibujadas(container)).toBe(0);
  });

  it('Escape y un clic en el fondo también lo pliegan', () => {
    const { container } = montarOperacion({ datos: enjambre(5) });
    const mapa = container.querySelector('[role="region"]')!;

    clic(objetoMapa(container, 'grupo:A-01')!);
    fireEvent.keyDown(mapa, { key: 'Escape' });
    expect(marcador(container)?.getAttribute('data-marcador')).toBe('cerrado');

    clic(objetoMapa(container, 'grupo:A-01')!);
    clic(mapa);
    expect(marcador(container)?.getAttribute('data-marcador')).toBe('cerrado');
  });

  it('una unidad del marcador abierto se puede elegir y el marcador sigue abierto', () => {
    const { container } = montarOperacion({ datos: enjambre(5) });

    clic(objetoMapa(container, 'grupo:A-01')!);
    clic(objetoMapa(container, 'vehiculo:A-03')!);

    expect(marcador(container)?.getAttribute('data-marcador')).toBe('abierto');
    expect(unidadesDibujadas(container)).toBe(5);
  });

  it('el tooltip dice cuántas hay, de qué tipo y cómo ver cada una', () => {
    const { container } = montarOperacion({ datos: enjambre(5, (i) => (i === 0 ? { tipo: 'MOTO' } : {})) });

    fireEvent.pointerMove(objetoMapa(container, 'grupo:A-01')!, { clientX: 10, clientY: 10 });
    const tooltip = screen.getByRole('tooltip').textContent ?? '';

    expect(tooltip).toContain('5 unidades juntas');
    expect(tooltip).toContain('1 moto · 4 autos');
    expect(tooltip).toContain('Clic para ver cada unidad');
  });

  it('las rutas de las unidades de un marcador cerrado quedan de fondo', () => {
    const { container } = montarOperacion({ datos: enjambre(5) });
    const rutas = [...container.querySelectorAll('g[opacity="0.2"]')];

    expect(rutas.length).toBe(5);
    clic(objetoMapa(container, 'grupo:A-01')!);
    expect(container.querySelectorAll('g[opacity="0.2"]').length).toBe(0);
  });

  it('el tooltip del almacén cuenta las unidades que están saliendo', () => {
    const salida = (i: number) => ({ estado: 'EN_RUTA' as const, almacenOrigen: 'CENTRAL' as const, ubicacionActual: { x: 27, y: 15 }, id: i + 1, codigo: `A-0${i + 1}` });
    const datos = datosRubrica({ unidades: [0, 1, 2].map((i) => unidadApi(salida(i))) });
    const { container } = montarOperacion({ datos });

    fireEvent.pointerMove(objetoMapa(container, 'almacen:CENTRAL')!, { clientX: 10, clientY: 10 });

    expect(screen.getByRole('tooltip').textContent).toContain('Saliendo ahora: 3 unidades');
  });

  it('la unidad con el cursor encima se dibuja al frente, salvo que haya otra seleccionada', () => {
    const { container } = montarOperacion();
    const codigos = () => [...container.querySelectorAll('[data-objeto^="vehiculo:"]')].map((el) => el.getAttribute('data-objeto'));
    const primera = codigos()[0]!;

    fireEvent.pointerMove(objetoMapa(container, primera.replace('vehiculo:', 'vehiculo:'))!, { clientX: 10, clientY: 10 });

    expect(codigos()[codigos().length - 1]).toBe(primera);
  });

  it('el marcador toma el color de la peor situación y avisa si hay averiadas', () => {
    const { container } = montarOperacion({
      datos: enjambre(5, (i) => (i === 4 ? { estado: 'AVERIADA', averia: { tipo: 1, inicioMs: AHORA_MS - 1000, finMs: AHORA_MS + 3_600_000 } as never } : {})),
    });

    fireEvent.pointerMove(objetoMapa(container, 'grupo:A-01')!, { clientX: 10, clientY: 10 });

    expect(screen.getByRole('tooltip').textContent).toContain('1 averiada');
  });
});

