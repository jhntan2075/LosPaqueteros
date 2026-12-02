// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INICIO_MS, mensajeEstado, unidadApi } from '../test/fabricas';
import type { MensajeEstadoApi } from '../types/api';
import { admisionDeAverias } from './useAverias';
import {
  MAXIMO_INSTANTANEAS,
  PASO_REPRODUCCION_MS,
  agregarInstantanea,
  instantaneaEn,
  olvidarGrabaciones,
  useRevisionCorrida,
  type Instantanea,
  type RevisionCorrida,
} from './useRevisionCorrida';
import { ControlesRevision, FranjaRevision } from '../components/simulacion/ControlesRevision';

const MIN = 60_000;
const en = (minuto: number, sobrescribir: Partial<MensajeEstadoApi> = {}) =>
  mensajeEstado({ relojSimuladoMs: INICIO_MS + minuto * MIN, pasoSc: minuto, ...sobrescribir });

beforeEach(olvidarGrabaciones);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('grabación de instantáneas', () => {
  it('se guardan en orden; la repetida reemplaza a la última y la atrasada se ignora', () => {
    let lista: Instantanea[] = [];
    lista = agregarInstantanea(lista, en(0));
    lista = agregarInstantanea(lista, en(3));
    const pausada = en(3, { estado: 'PAUSADA' });
    lista = agregarInstantanea(lista, pausada);
    expect(agregarInstantanea(lista, en(1))).toBe(lista);
    expect(lista.map((i) => i.relojMs - INICIO_MS)).toEqual([0, 3 * MIN]);
    expect(lista[1].mensaje).toBe(pausada);
  });

  it('al pasarse del máximo, la mitad antigua queda con una de cada dos y la reciente se conserva entera', () => {
    let lista: Instantanea[] = [];
    for (let m = 0; m <= MAXIMO_INSTANTANEAS; m++) lista = agregarInstantanea(lista, en(m));
    expect(lista.length).toBeLessThanOrEqual(MAXIMO_INSTANTANEAS);
    expect(lista[0].relojMs).toBe(INICIO_MS);
    expect(lista.at(-1)!.relojMs).toBe(INICIO_MS + MAXIMO_INSTANTANEAS * MIN);
    // Las últimas siguen siendo consecutivas.
    expect(lista.at(-2)!.relojMs).toBe(INICIO_MS + (MAXIMO_INSTANTANEAS - 1) * MIN);
  });

  it('busca la última instantánea en o antes del instante', () => {
    const lista = [en(0), en(3), en(6)].reduce<Instantanea[]>(agregarInstantanea, []);
    expect(instantaneaEn(lista, INICIO_MS + 4 * MIN)!.relojMs).toBe(INICIO_MS + 3 * MIN);
    expect(instantaneaEn(lista, INICIO_MS + 6 * MIN)!.relojMs).toBe(INICIO_MS + 6 * MIN);
    expect(instantaneaEn(lista, INICIO_MS - 1)).toBeUndefined();
  });
});

describe('useRevisionCorrida', () => {
  const montar = () =>
    renderHook(({ mensaje }) => useRevisionCorrida('ej-1', mensaje, [], mensaje.relojSimuladoMs), { initialProps: { mensaje: en(0) } });

  it('retrocede sobre lo grabado, muestra ese momento sin acciones y vuelve al vivo al alcanzarlo', () => {
    const conA01 = (minuto: number) => en(minuto, { unidades: [unidadApi({ codigo: `A-${minuto}`, estado: 'EN_RUTA' })] });
    const { result, rerender } = renderHook(({ mensaje }) => useRevisionCorrida('ej-1', mensaje, [], mensaje.relojSimuladoMs), {
      initialProps: { mensaje: conA01(0) },
    });
    rerender({ mensaje: conA01(30) });
    rerender({ mensaje: conA01(60) });
    expect(result.current.datos).toBeNull();
    expect(result.current.revision.desdeMs).toBe(INICIO_MS);

    act(() => result.current.revision.mover(-40 * MIN));
    expect(result.current.revision.instanteMs).toBe(INICIO_MS + 20 * MIN);
    // A los 20 min se ve la instantánea de los 0 min (la última antes de ese momento).
    expect(result.current.datos!.flota[0].codigo).toBe('A-0');
    expect(result.current.datos!.enRevision).toBe(true);
    expect(admisionDeAverias(result.current.datos!).admite).toBe(false);

    act(() => result.current.revision.mover(-2 * 60 * MIN));
    expect(result.current.revision.instanteMs).toBe(INICIO_MS);

    act(() => result.current.revision.mover(2 * 60 * MIN));
    expect(result.current.revision.instanteMs).toBeNull();
    expect(result.current.datos).toBeNull();
  });

  it('reproduce desde el momento revisado y se detiene al llegar al vivo', () => {
    vi.useFakeTimers();
    const { result, rerender } = montar();
    rerender({ mensaje: en(4) });
    act(() => result.current.revision.irA(INICIO_MS));
    act(() => result.current.revision.alternarReproduccion());
    expect(result.current.revision.reproduciendo).toBe(true);
    act(() => vi.advanceTimersByTime(250));
    expect(result.current.revision.instanteMs).toBe(INICIO_MS + PASO_REPRODUCCION_MS);
    act(() => vi.advanceTimersByTime(250));
    expect(result.current.revision.instanteMs).toBeNull();
    expect(result.current.revision.reproduciendo).toBe(false);
  });

  it('la grabación se conserva al desmontar y volver a abrir la misma corrida', () => {
    const { rerender, unmount } = montar();
    rerender({ mensaje: en(30) });
    unmount();
    const { result } = montar();
    expect(result.current.revision.desdeMs).toBe(INICIO_MS);
  });
});

describe('controles de revisión', () => {
  const revision = (sobrescribir: Partial<RevisionCorrida> = {}): RevisionCorrida => ({
    instanteMs: null,
    desdeMs: INICIO_MS,
    hastaMs: INICIO_MS + 60 * MIN,
    reproduciendo: false,
    irA: vi.fn(),
    mover: vi.fn(),
    alternarReproduccion: vi.fn(),
    volverAlVivo: vi.fn(),
    ...sobrescribir,
  });

  it('en vivo solo se puede retroceder', () => {
    const r = revision();
    render(<ControlesRevision revision={r} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retroceder 10 minutos' }));
    expect(r.mover).toHaveBeenCalledWith(-10 * MIN);
    expect((screen.getByRole('button', { name: 'Adelantar 1 hora' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /En vivo/ })).toBeNull();
  });

  it('revisando se puede adelantar, reproducir y volver al vivo; la franja dice qué momento se ve', () => {
    const r = revision({ instanteMs: INICIO_MS + 20 * MIN });
    render(
      <>
        <ControlesRevision revision={r} />
        <FranjaRevision revision={r} />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Adelantar 1 hora' }));
    expect(r.mover).toHaveBeenCalledWith(60 * MIN);
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir desde aquí' }));
    expect(r.alternarReproduccion).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /En vivo/ }));
    expect(r.volverAlVivo).toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Revisando el 03/03 08:20');
  });
});
