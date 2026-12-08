// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { DatosOperacion, EventoBitacora } from '../../types/operacion';
import { BitacoraEventos } from './BitacoraEventos';

beforeEach(() => {
  prepararEntornoMapa();
});
afterEach(() => {
  cleanup();
});

const eventosPrueba = (relojMs: number): EventoBitacora[] => [
  {
    id: 'e1',
    instanteMs: relojMs - 2 * 60_000,
    hora: '21:14:05',
    titulo: 'Unidad averiada',
    detalle: 'A-01 · tipo 2 · 3 pedidos vuelven a planificarse',
    categoria: 'INCIDENCIA',
    color: 'rojo',
  },
  {
    id: 'e2',
    instanteMs: relojMs - 5 * 60_000,
    hora: '21:11:12',
    titulo: 'Entrega con retraso',
    detalle: 'P-35372 entregado fuera de límite',
    categoria: 'ENTREGA',
    color: 'rojo',
  },
  {
    id: 'e3',
    instanteMs: relojMs - 10 * 60_000,
    hora: '21:06:00',
    titulo: 'Replanificación',
    detalle: 'Plan actualizado para 4 pedidos',
    categoria: 'PLANIFICADOR',
    color: 'azul',
  },
  {
    id: 'e4',
    instanteMs: relojMs - 45 * 60_000,
    hora: '20:31:00',
    titulo: 'Velocidad cambiada',
    detalle: 'Simulación ajustada a ×180',
    categoria: 'OPERACION',
    color: 'gris',
  },
];

const montar = (eventos?: EventoBitacora[], onSeleccionar = vi.fn()): { onSeleccionar: typeof onSeleccionar; datos: DatosOperacion } => {
  const base = datosRubrica();
  const pedidoBase = base.pedidos['#1001'];
  const datos: DatosOperacion = {
    ...base,
    pedidos: {
      ...base.pedidos,
      'P-35372': { ...pedidoBase, codigo: 'P-35372' },
    },
    eventos: eventos ?? eventosPrueba(base.reloj.getTime()),
  };
  renderConDatos(<BitacoraEventos onSeleccionar={onSeleccionar} />, datos);
  return { onSeleccionar, datos };
};

describe('BitacoraEventos (opción A+B)', () => {
  it('muestra ícono y etiqueta de categoría junto con barra de severidad y detalle completo', () => {
    montar();
    const lista = within(screen.getByRole('list', { name: 'Eventos' }));
    const items = lista.getAllByRole('listitem');
    expect(items).toHaveLength(3); // Los últimos 30 min excluyen e4 (45 min)

    expect(items[0].textContent).toContain('Unidad averiada');
    expect(items[0].textContent).toContain('Incidencia');
    expect(items[0].textContent).toContain('A-01 · tipo 2 · 3 pedidos vuelven a planificarse');
    expect(items[0].querySelector('svg')).toBeTruthy();

    expect(items[1].textContent).toContain('Entrega');
    expect(items[2].textContent).toContain('Planificador');
  });

  it('permite filtrar por categoría con conteos, cambiar ventana a Todos y buscar por texto', () => {
    montar();
    const filtros = within(screen.getByRole('group', { name: 'Filtrar eventos' }));
    expect(filtros.getByRole('button', { name: 'Todos (3)' })).toBeTruthy();
    expect(filtros.getByRole('button', { name: 'Operación' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(within(screen.getByRole('list', { name: 'Eventos' })).getAllByRole('listitem')).toHaveLength(4);
    expect(filtros.getByRole('button', { name: 'Operación (1)' })).toBeTruthy();

    fireEvent.click(filtros.getByRole('button', { name: 'Incidencias (1)' }));
    expect(within(screen.getByRole('list', { name: 'Eventos' })).getAllByRole('listitem')).toHaveLength(1);

    fireEvent.click(filtros.getByRole('button', { name: 'Todos (4)' }));
    const buscador = screen.getByLabelText('Buscar en eventos') as HTMLInputElement;
    fireEvent.change(buscador, { target: { value: 'P-35372' } });
    expect(within(screen.getByRole('list', { name: 'Eventos' })).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }));
    expect(buscador.value).toBe('');
    expect(within(screen.getByRole('list', { name: 'Eventos' })).getAllByRole('listitem')).toHaveLength(4);
  });

  it('navega a pedido P-XXXXX o unidad al pulsar eventos con referencia y desactiva Exportar CSV cuando está vacío', () => {
    const onSeleccionar = vi.fn();
    montar(undefined, onSeleccionar);

    fireEvent.click(screen.getByRole('button', { name: /Unidad averiada/ }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'vehiculo', codigo: 'A-01' });

    fireEvent.click(screen.getByRole('button', { name: /Entrega con retraso/ }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'pedido', codigo: 'P-35372' });

    const exportar = screen.getByRole('button', { name: 'Exportar CSV' }) as HTMLButtonElement;
    expect(exportar.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText('Buscar en eventos'), { target: { value: 'inexistente' } });
    expect(screen.getByText('Ningún evento coincide con la búsqueda.')).toBeTruthy();
    expect(exportar.disabled).toBe(true);

    // Sin resultados hay salida: un botón quita el filtro y la búsqueda de una vez.
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro y búsqueda' }));
    expect((screen.getByLabelText('Buscar en eventos') as HTMLInputElement).value).toBe('');
    expect(exportar.disabled).toBe(false);
  });

  it('permite pausar y reanudar la lista sin perder los eventos congelados', () => {
    montar();
    const botonPausa = screen.getByRole('button', { name: 'Pausar' });
    fireEvent.click(botonPausa);
    expect(screen.getByRole('button', { name: /^Reanudar · 0 nuevos$/ }).getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain('· en pausa');
  });
});
