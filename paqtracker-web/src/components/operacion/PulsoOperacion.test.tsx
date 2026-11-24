// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { datosRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { PulsoOperacion } from './PulsoOperacion';

beforeEach(() => {
  prepararEntornoMapa();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PulsoOperacion', () => {
  it('G01–G04 · incluye los indicadores globales', () => {
    renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />);
    const g = within(screen.getByRole('region', { name: 'Ocupación global' }));
    expect(g.getByRole('button', { name: /^Flota: 78 %/ })).toBeTruthy();
    expect(g.getByRole('button', { name: /^Almacenes: 25 %/ })).toBeTruthy();
  });

  it('muestra los resultados del día de la API', () => {
    renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />);
    const dia = within(screen.getByRole('region', { name: 'Resultados del día' }));
    expect(dia.getByRole('button', { name: /^Cumplimiento: 100,0 %/ })).toBeTruthy();
    expect(dia.getByRole('button', { name: /^En camino: 2 pedidos/ })).toBeTruthy();
    expect(dia.getByRole('button', { name: /^En espera de unidad: 1/ })).toBeTruthy();
    expect(dia.getByRole('button', { name: /^Entregados hoy: 1, 0 con retraso/ })).toBeTruthy();
  });

  it('los resultados abren Pedidos; los indicadores, Flota y Almacenes', () => {
    const onSeleccionar = vi.fn();
    renderConDatos(<PulsoOperacion onSeleccionar={onSeleccionar} />);
    fireEvent.click(screen.getByRole('button', { name: /^En camino/ }));
    expect(onSeleccionar).toHaveBeenLastCalledWith({ tipo: 'pedidos' });
    fireEvent.click(screen.getByRole('button', { name: /^Almacenes: 25 %/ }));
    expect(onSeleccionar).toHaveBeenLastCalledWith({ tipo: 'almacenes' });
  });

  it('prioridad en pantallas angostas', () => {
    renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />);
    expect(screen.getByRole('button', { name: /^En espera/ }).className).toContain('hidden 2xl:flex');
    expect(screen.getByRole('button', { name: /^Entregados hoy/ }).className).toContain('hidden min-[1800px]:flex');
  });

  it('en la barra no se parte ni se encoge: sin saltos de línea y con el reporte compacto', () => {
    const { container } = renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />, datosRubrica({ tipoEscenario: 'DIA_A_DIA' }));
    const raiz = container.firstElementChild!;
    expect(raiz.className).toContain('shrink-0');
    expect(raiz.className).toContain('whitespace-nowrap');
    expect(screen.getByRole('button', { name: 'Generar reporte de cierre' }).querySelector('span')!.className).toContain('hidden min-[1800px]:inline');
  });

  it('los botones del pulso muestran un anillo de foco por dentro (la sección recorta lo que sale)', () => {
    renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />);
    for (const nombre of [/^Cumplimiento/, /^En camino/, /^Flota/, /^Almacenes/]) {
      const clase = screen.getByRole('button', { name: nombre }).className;
      expect(clase).toContain('focus-visible:ring-inset');
      expect(clase).toContain('focus-visible:ring-primary-600');
      expect(clase).not.toContain('ring-primary-600/30');
    }
  });

  describe('variante panel (celular)', () => {
    it('apila el resumen: los cuatro resultados y el reporte de cierre, sin ocultar ninguno por ancho', () => {
      const { container } = renderConDatos(<PulsoOperacion variante="panel" onSeleccionar={() => {}} />, datosRubrica({ tipoEscenario: 'DIA_A_DIA' }));
      expect(container.firstElementChild!.className).toContain('flex-col');
      const seccion = screen.getByRole('region', { name: 'Resultados del día' });
      expect(seccion.className).toContain('grid');
      expect(seccion.className).toContain('grid-cols-2');
      expect(seccion.className).not.toContain('rounded-full');
      const dia = within(seccion);
      for (const nombre of [/^Cumplimiento/, /^En camino/, /^En espera/, /^Entregados hoy/]) {
        const boton = dia.getByRole('button', { name: nombre });
        expect(boton.className).not.toContain('hidden');
      }
      const reporte = screen.getByRole('button', { name: 'Generar reporte de cierre' });
      expect(reporte.className).toContain('w-full');
      expect(reporte.querySelector('span')?.className ?? '').not.toContain('hidden');
    });
  });

  it('G09 · el reporte de cierre está en el pulso', () => {
    renderConDatos(<PulsoOperacion onSeleccionar={() => {}} />, datosRubrica({ tipoEscenario: 'DIA_A_DIA' }));
    expect(screen.getByRole('button', { name: 'Generar reporte de cierre' })).toBeTruthy();
  });
});
