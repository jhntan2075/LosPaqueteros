// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProveedorAnuncios } from '../components/layout/Anuncios';
import { AvisoCriticos } from '../components/operacion/AvisoCriticos';
import type { AlertaOperacion } from '../lib/atencion';
import { useCriticosNuevos } from './useCriticosNuevos';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const alerta = (id: string, gravedad: AlertaOperacion['gravedad'] = 'critica'): AlertaOperacion => ({
  id,
  grupo: 'pedidos',
  gravedad,
  titulo: `Pedido ${id}`,
  detalle: '',
  accion: { tipo: 'centrar', punto: { x: 0, y: 0 } },
});
const A = alerta('A');
const B = alerta('B');
const C = alerta('C');
const D = alerta('D');

function montar(inicial: AlertaOperacion[], activo = true) {
  return renderHook(({ alertas, activo: a }) => useCriticosNuevos(alertas, a), { initialProps: { alertas: inicial, activo } });
}

describe('useCriticosNuevos', () => {
  it('los críticos presentes al cargar no se avisan', () => {
    const { result } = montar([A, B]);
    expect(result.current.nuevas).toEqual([]);
  });
  it('avisa los que aparecen después y no los avisos que no son críticos', () => {
    const { result, rerender } = montar([A]);
    rerender({ alertas: [A, B, alerta('E', 'aviso')], activo: true });
    expect(result.current.nuevas.map((a) => a.id)).toEqual(['B']);
    rerender({ alertas: [A, B, C], activo: true });
    expect(result.current.nuevas.map((a) => a.id)).toEqual(['B', 'C']);
    rerender({ alertas: [A, C], activo: true });
    expect(result.current.nuevas.map((a) => a.id)).toEqual(['C']);
  });
  it('uno que sale y vuelve antes de 60 s no se repite', () => {
    const { result, rerender } = montar([]);
    rerender({ alertas: [A], activo: true });
    act(() => result.current.descartar());
    vi.advanceTimersByTime(120_000);
    rerender({ alertas: [], activo: true });
    vi.advanceTimersByTime(30_000);
    rerender({ alertas: [A], activo: true });
    expect(result.current.nuevas).toEqual([]);
    rerender({ alertas: [], activo: true });
    vi.advanceTimersByTime(61_000);
    rerender({ alertas: [A], activo: true });
    expect(result.current.nuevas.map((a) => a.id)).toEqual(['A']);
  });
  it('no avisa mientras está inactivo ni después lo que llegó en ese rato', () => {
    const { result, rerender } = montar([A], false);
    rerender({ alertas: [A, B], activo: false });
    expect(result.current.nuevas).toEqual([]);
    rerender({ alertas: [A, B], activo: true });
    expect(result.current.nuevas).toEqual([]);
  });
});

describe('AvisoCriticos', () => {
  const montarAviso = (alertas: AlertaOperacion[]) => {
    const manejadores = { onVer: vi.fn(), onDescartar: vi.fn() };
    render(
      <ProveedorAnuncios>
        <AvisoCriticos alertas={alertas} {...manejadores} />
      </ProveedorAnuncios>,
    );
    return manejadores;
  };
  const tarjeta = () => document.querySelector<HTMLElement>('[data-aviso="criticos"]')!;
  const anunciado = () => [...document.querySelectorAll('[data-anuncios] p')].map((p) => p.textContent);

  it('tres críticos nuevos se agrupan; uno solo muestra su título', () => {
    montarAviso([B, C, D]);
    expect(tarjeta().textContent).toContain('3 pedidos urgentes nuevos');
    cleanup();
    montarAviso([B]);
    expect(tarjeta().textContent).toContain('Pedido urgente nuevo: Pedido B');
  });
  it('lo anunciado es solo el mensaje (sin botones) y el aviso no roba el foco', () => {
    const m = montarAviso([B]);
    expect(anunciado()).toEqual(['Hay un pedido urgente más: Pedido B']);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Ver urgentes' }));
    expect(m.onVer).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso de pedidos urgentes' }));
    expect(m.onDescartar).toHaveBeenCalled();
  });
  it('al irse el aviso deja de anunciarse', () => {
    const aviso = (alertas: AlertaOperacion[]) => (
      <ProveedorAnuncios>
        <AvisoCriticos alertas={alertas} onVer={vi.fn()} onDescartar={vi.fn()} />
      </ProveedorAnuncios>
    );
    const { rerender } = render(aviso([B]));
    expect(anunciado()).toHaveLength(1);
    rerender(aviso([]));
    expect(anunciado()).toEqual([]);
  });
  it('cerrado con el puntero encima, el siguiente aviso vuelve a irse solo', () => {
    const onDescartar = vi.fn();
    const aviso = (alertas: AlertaOperacion[]) => <AvisoCriticos alertas={alertas} onVer={vi.fn()} onDescartar={onDescartar} />;
    const { rerender } = render(aviso([B]));
    fireEvent.mouseEnter(tarjeta());
    // "Cerrar" vacía la lista: el aviso desaparece sin que llegue a salir el puntero.
    rerender(aviso([]));
    rerender(aviso([C]));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onDescartar).toHaveBeenCalledTimes(1);
  });
  it('se va solo a los 10 s, salvo con el puntero o el foco encima', () => {
    const m = montarAviso([B]);
    fireEvent.mouseEnter(tarjeta());
    act(() => vi.advanceTimersByTime(30_000));
    expect(m.onDescartar).not.toHaveBeenCalled();
    fireEvent.mouseLeave(tarjeta());
    act(() => vi.advanceTimersByTime(10_000));
    expect(m.onDescartar).toHaveBeenCalledTimes(1);
  });
});
