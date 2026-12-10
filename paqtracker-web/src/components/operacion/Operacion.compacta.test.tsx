// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { DatosOperacion } from '../../types/operacion';
import { CONSULTA_CELULAR } from '../../hooks/useConsultaMedios';
import { ModuloOperacion } from './ModuloOperacion';
import { PanelLateral } from './PanelLateral';

// Panel derecho compacto (filtros plegados) y aviso de operación sin pedidos.

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const nada = () => {};
type PropsPanel = Partial<React.ComponentProps<typeof PanelLateral>>;
const panel = (props: PropsPanel) =>
  renderConDatos(
    <PanelLateral variante="columna" seleccion={{ tipo: 'flota' }} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} {...props} />,
  );
const modulo = (datos: DatosOperacion, props: Partial<React.ComponentProps<typeof ModuloOperacion>> = {}) =>
  renderConDatos(<ModuloOperacion subvista="vivo" onCambiarSubvista={nada} {...props} />, datos);
const sinPedidos = (): DatosOperacion => {
  const datos = datosRubrica();
  return { ...datos, pedidos: {}, flota: datos.flota.map((u) => ({ ...u, estado: 'DISPONIBLE' as const, averia: undefined, paradas: [] })) };
};

const grupo = (name: string) => screen.queryByRole('group', { name });
const botonFiltros = () => screen.getByRole('button', { name: /^Filtrar lista/ });

describe('Panel derecho compacto', () => {
  it('Almacenes no repite el tipo ni "Sin tope" en la fila', () => {
    const { container } = panel({ seleccion: { tipo: 'almacenes' } });
    const fila = (codigo: string) => container.querySelector(`[data-almacen="${codigo}"]`)!.textContent!;
    expect(fila('CENTRAL').match(/Sin tope/g)).toHaveLength(1);
    expect(fila('CENTRAL').match(/Central/g)).toHaveLength(1);
    expect(fila('INTERMEDIO_1').match(/Intermedio/g)).toHaveLength(1);
    expect(container.textContent).toContain('23:59');
    expect(fila('CENTRAL')).toContain('(27,14)');
    expect(container.textContent).not.toMatch(/[↗⏱✓]/);
  });

  it('Almacenes resalta con tinte suave el intermedio con stock bajo y muestra las 3 celdas de envíos', () => {
    const { container } = panel({ seleccion: { tipo: 'almacenes' } });
    const intermedio1 = container.querySelector('[data-almacen="INTERMEDIO_1"]')!;
    const intermedio2 = container.querySelector('[data-almacen="INTERMEDIO_2"]')!;
    expect(intermedio2.className).toContain('bg-critical-50');
    expect(intermedio2.textContent).toContain('Stock bajo');
    expect(intermedio1.textContent).toContain('0 en camino');
    expect(intermedio1.textContent).toContain('0 por salir');
    expect(intermedio1.textContent).toContain('0 entregados');
  });

  it('Flota arranca con los filtros plegados y el orden a la vista', () => {
    panel({});
    expect(grupo('Filtrar unidades')).toBeNull();
    expect(screen.queryByLabelText('Minutos como máximo')).toBeNull();
    expect(screen.getByLabelText('Ordenar por')).toBeTruthy();
    expect(botonFiltros().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(botonFiltros());
    expect(botonFiltros().getAttribute('aria-expanded')).toBe('true');
    expect(grupo('Filtrar unidades')).toBeTruthy();
    expect(grupo('Distancia al destino')).toBeTruthy();
    expect(screen.getByLabelText('Minutos como máximo')).toBeTruthy();
  });

  it('E11 · el filtro por rangos de km queda siempre a la vista y se recuerda', () => {
    const primera = panel({});
    const rango = () => within(grupo('Distancia al destino')!).getByRole('button', { name: '10–20 km' });
    fireEvent.click(rango());
    expect(rango().getAttribute('aria-pressed')).toBe('true');
    // No se cuenta entre los plegados: ya se ve marcado.
    expect(botonFiltros().getAttribute('aria-label')).toBe('Filtrar lista');
    primera.unmount();
    panel({});
    expect(rango().getAttribute('aria-pressed')).toBe('true');
  });

  it('con filtros plegados dice cuáles están activos y permite quitarlos', () => {
    panel({ filtros: { version: 1, flota: 'DISPONIBLE' } });
    expect(botonFiltros().getAttribute('aria-label')).toBe('Filtrar lista, 1 activo');
    const activos = screen.getByRole('status', { name: 'Filtros activos' });
    expect(activos.textContent).toContain('Disponibles');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(screen.queryByRole('status', { name: 'Filtros activos' })).toBeNull();
    expect(botonFiltros().getAttribute('aria-label')).toBe('Filtrar lista');
  });

  it('Flota conserva la carga por tipo, dice la saturación y no repite las averías', () => {
    panel({});
    expect(screen.getByRole('meter', { name: 'Carga a bordo de auto' })).toBeTruthy();
    expect(document.body.textContent).toContain('2 de 4 en ruta (50 %)');
    expect(document.body.textContent).toContain('Carga a bordo total: 78 %');
    expect(screen.queryByText(/Requiere atención/)).toBeNull();
    expect(screen.queryByText(/unidad averiada|unidades averiadas/)).toBeNull();
  });

  it('Flota permite buscar por código o tipo, filtrar en un clic y distinguir unidades detenidas', () => {
    panel({});
    expect(document.body.textContent).toContain('Clic: ver en el mapa · › abre el detalle');

    const filaBici = document.querySelector('[data-fila-unidad="B-01"]')!;
    const filaAutoDisp = document.querySelector('[data-fila-unidad="A-02"]')!;
    expect(filaBici.textContent).toContain('Avería tipo 1');
    expect(filaAutoDisp.textContent).toContain('Disponible en almacén');

    // Buscador por código o tipo y botón para limpiar.
    const buscador = screen.getByLabelText('Buscar unidad') as HTMLInputElement;
    fireEvent.change(buscador, { target: { value: 'moto' } });
    expect([...document.querySelectorAll('[data-unidad]')].map((b) => b.getAttribute('data-unidad'))).toEqual(['M-01']);
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(buscador.value).toBe('');
    expect(document.querySelectorAll('[data-unidad]')).toHaveLength(4);

    // «Carga completa» sigue a un clic: la fila de atención filtra las unidades llenas.
    const botonLlenas = screen.getByRole('button', { name: /al 100 % de carga/ });
    fireEvent.click(botonLlenas);
    expect([...document.querySelectorAll('[data-unidad]')].map((b) => b.getAttribute('data-unidad'))).toEqual(['M-01']);
    expect(screen.getByRole('status', { name: 'Filtros activos' }).textContent).toContain('Al 100 % de carga');
    fireEvent.click(botonLlenas);
    expect(document.querySelectorAll('[data-unidad]')).toHaveLength(4);
  });

  it('Pedidos arranca con los filtros plegados, con buscador y orden a la vista', () => {
    panel({ seleccion: { tipo: 'pedidos' }, filtros: { version: 1, pedidos: 'CRITICOS' } });
    expect(grupo('Filtrar pedidos')).toBeNull();
    expect(screen.getByLabelText('Buscar en la lista de pedidos')).toBeTruthy();
    expect(screen.getByLabelText('Ordenar por')).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Filtros activos' }).textContent).toContain('Urgentes');
    fireEvent.click(botonFiltros());
    const criticos = within(grupo('Filtrar pedidos')!).getByRole('button', { name: /^Urgentes/ });
    expect(criticos.getAttribute('aria-pressed')).toBe('true');
  });

  it('Pedidos muestra holgura y límite, filtros con conteo, sentido de orden y cliente al buscar', () => {
    const base = datosRubrica();
    const conFraccion = {
      ...base,
      pedidos: {
        ...base.pedidos,
        '#1001': {
          ...base.pedidos['#1001'],
          // La instantánea de la rúbrica no trae cliente; la búsqueda de abajo lo necesita.
          cliente: 'Cliente 1',
          horaLimiteFecha: new Date(base.reloj.getTime() + 20 * 60_000),
          fracciones: [
            {
              codigo: '#1001·1',
              pedido: '#1001',
              indice: 1,
              unidad: 'A-01',
              origen: 'CENTRAL' as const,
              cantidad: 3,
              salida: new Date(base.reloj.getTime() - 10 * 60_000),
              llegada: new Date(base.reloj.getTime() + 30 * 60_000),
              estado: 'EN_CAMINO' as const,
            },
          ],
        },
        '#1002': {
          ...base.pedidos['#1002'],
          horaLimiteFecha: new Date(base.reloj.getTime() + 5 * 60_000),
        },
      },
    };
    renderConDatos(
      <PanelLateral variante="columna" seleccion={{ tipo: 'pedidos' }} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} />,
      conFraccion,
    );
    const fila1001 = document.querySelector('[data-pedido="#1001"]')!;
    const fila1002 = document.querySelector('[data-pedido="#1002"]')!;
    expect(fila1001.textContent).toContain('03:00');
    expect(fila1002.textContent).toContain('antes de');
    expect(fila1002.textContent).toContain('02:30');

    // Los chips con conteo viven en Filtrar lista; el segundo clic en el mismo chip no los quita (se vuelve a Todos).
    fireEvent.click(screen.getByRole('button', { name: /^Filtrar lista/ }));
    const filtros = within(screen.getByRole('group', { name: 'Filtrar pedidos' }));
    const botonCritico = filtros.getByRole('button', { name: 'Urgentes (1)' });
    expect(filtros.getByRole('button', { name: 'En espera (1)' })).toBeTruthy();
    fireEvent.click(botonCritico);
    expect(document.querySelectorAll('[data-pedido]')).toHaveLength(1);
    expect(document.querySelector('[data-pedido="#1002"]')).toBeTruthy();
    fireEvent.click(filtros.getByRole('button', { name: /^Todos/ }));
    expect(document.querySelectorAll('[data-pedido]').length).toBeGreaterThan(1);

    // Sentido de orden ascendente/descendente.
    const ordenAntes = [...document.querySelectorAll('[data-pedido]')].map((e) => e.getAttribute('data-pedido'));
    expect(ordenAntes[0]).toBe('#1002');
    fireEvent.click(screen.getByRole('button', { name: 'Orden ascendente; cambiar a descendente' }));
    const ordenDespues = [...document.querySelectorAll('[data-pedido]')].map((e) => e.getAttribute('data-pedido'));
    expect(ordenDespues[0]).toBe('#1003');
    expect(ordenDespues.at(-1)).toBe('#1002');

    // Al buscar por cliente, muestra el cliente en la fila y ofrece botón para limpiar.
    const buscador = screen.getByLabelText('Buscar en la lista de pedidos') as HTMLInputElement;
    fireEvent.change(buscador, { target: { value: 'Cliente 1' } });
    expect(document.querySelector('[data-pedido="#1001"]')!.textContent).toContain('Cliente: Cliente 1');
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(buscador.value).toBe('');
  });

  it('Simulación no pliega nada', () => {
    panel({ variante: 'flotante' });
    expect(grupo('Filtrar unidades')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Filtrar lista/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Requiere atención/ })).toBeNull();
  });
});

describe('Operación sin pedidos pendientes', () => {
  const aviso = () => screen.queryByText('No hay pedidos pendientes');

  it('lo explica, dice dónde están las unidades y ofrece registrar', () => {
    const datos = sinPedidos();
    const registrar = vi.fn();
    modulo(datos, { onRegistrarPedido: registrar });
    expect(aviso()).toBeTruthy();
    expect(screen.getByText(`Las ${datos.flota.length} unidades están disponibles en los almacenes.`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('no afirma que todas están disponibles si alguna no lo está', () => {
    modulo({ ...datosRubrica(), pedidos: {} });
    expect(aviso()).toBeTruthy();
    expect(screen.queryByText(/están disponibles en los almacenes/)).toBeNull();
  });

  it('no aparece con pedidos pendientes ni con la operación terminada', () => {
    modulo(datosRubrica());
    expect(aviso()).toBeNull();
    cleanup();
    modulo({ ...sinPedidos(), estadoEjecucion: 'FINALIZADA' });
    expect(aviso()).toBeNull();
  });
});

describe('Panel derecho compacto · sin recortes', () => {
  it('las filas de fracciones muestran su segunda línea completa', () => {
    const datos = datosRubrica();
    const [pedido] = Object.values(datos.pedidos).filter((p) => p.estado !== 'Entregado');
    const fraccion = (indice: number) => ({
      indice,
      codigo: `${pedido.codigo}·${indice}`,
      pedido: pedido.codigo,
      unidad: 'M-01',
      origen: 'CENTRAL' as const,
      cantidad: 1,
      salida: datos.reloj,
      llegada: datos.reloj,
      estado: 'EN_CAMINO' as const,
    });
    renderConDatos(
      <PanelLateral variante="columna" seleccion={{ tipo: 'pedidos' }} onSeleccionar={nada} onCerrar={nada} onCentrar={nada} />,
      { ...datos, pedidos: { ...datos.pedidos, [pedido.codigo]: { ...pedido, fracciones: [fraccion(1), fraccion(2)] } } },
    );
    const fracciones = document.querySelectorAll('[data-fraccion] button > span:last-child');
    expect(fracciones.length).toBeGreaterThan(0);
    fracciones.forEach((linea) => expect(linea.className).not.toContain('truncate'));
  });
});

describe('Operación sin pedidos en celular', () => {
  it('el aviso va fuera del recuadro del mapa para no taparlo', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: consulta === CONSULTA_CELULAR,
      addEventListener() {},
      removeEventListener() {},
    }));
    modulo(sinPedidos());
    const texto = screen.getByText('No hay pedidos pendientes');
    expect(texto.closest('[aria-roledescription="mapa"]')).toBeNull();
    expect(texto.closest('[data-zona="mapa"]')).toBeTruthy();
  });
});
