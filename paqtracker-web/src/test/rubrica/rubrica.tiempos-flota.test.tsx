// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextoRanuraRelojes } from '../../components/layout/ranuraRelojes';
import { ContextoTiempos } from '../../components/layout/contextoTiempos';
import { TiemposOperacion } from '../../components/layout/TiemposOperacion';
import { EstadoFlota } from '../../components/operacion/EstadoFlota';
import { ResumenOperacion } from '../../components/operacion/ResumenOperacion';
import { EncabezadoCorrida } from '../../components/simulacion/EncabezadoCorrida';
import { datosRubrica } from './escenario';
import { renderConDatos } from './montaje';

// Rúbrica c.1inf54.26-2 · criterios 35–41: relojes y tiempos de la simulación, y nivel de uso de la
// flota total. Las brechas van con `it.fails` (ver rubrica.mapa.test.tsx).

afterEach(cleanup);

const INICIO = new Date(2026, 0, 5, 0, 0, 0);
/** 1 d 02 h 03 m 04 s simulados después del inicio. */
const SIMULADO_MS = ((26 * 60 + 3) * 60 + 4) * 1000;
const RELOJ = new Date(INICIO.getTime() + SIMULADO_MS);
/** 8 min 30 s reales de ejecución. */
const REAL_MS = (8 * 60 + 30) * 1000;

/** Sin `hueco` los tiempos van en línea bajo la franja; con él, en la barra superior (donde los pone App). */
function montarEncabezado(hueco?: HTMLElement) {
  const encabezado = (
    <EncabezadoCorrida
      escenario="SIMULACION_PERIODO"
      estado="EJECUCION"
      inicio={INICIO}
      relojSimulado={RELOJ}
      simuladoMs={SIMULADO_MS}
      diasTotales={5}
      transcurridoRealMs={REAL_MS}
      factorAceleracion={180}
      marcas={[]}
      onDetener={async () => true}
      onSalir={() => {}}
      onVerInforme={() => {}}
    />
  );
  return render(hueco ? <ContextoRanuraRelojes.Provider value={hueco}>{encabezado}</ContextoRanuraRelojes.Provider> : encabezado);
}

/** Texto de un reloj (grupo con nombre: «Fecha y hora simulada» o «Fecha y hora real»), con su detalle. */
const bloque = (nombre: string) => screen.getByRole('group', { name: nombre }).textContent ?? '';

describe('Rúbrica · tiempos de la simulación', () => {
  it('C35 · muestra fecha, hora, minuto y segundo del momento simulado', () => {
    montarEncabezado();
    expect(bloque('Fecha y hora simulada')).toContain('6 ene 2026 · 02:03:04');
  });

  it('C36 · muestra fecha, hora, minuto y segundo del momento actual (tiempo real)', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 9, 28, 15, 4, 5));
    try {
      montarEncabezado();
      expect(bloque('Fecha y hora real')).toContain('28 oct 2026 · 15:04:05');
      // Se actualiza cada segundo.
      act(() => vi.advanceTimersByTime(1000));
      expect(bloque('Fecha y hora real')).toContain('28 oct 2026 · 15:04:06');
    } finally {
      vi.useRealTimers();
    }
  });

  it('C36 · en Operación los tiempos muestran la fecha y hora real junto al reloj de la operación', () => {
    render(
      <ContextoTiempos.Provider value={{ reloj: '28 oct 2026 · 15:04:05', conectado: true }}>
        <TiemposOperacion />
      </ContextoTiempos.Provider>,
    );
    expect(screen.getByRole('group', { name: 'Fecha y hora real' }).textContent).toMatch(/\d{1,2} \w{3} \d{4} · \d{2}:\d{2}:\d{2}/);
  });

  it('C37 · muestra el tiempo transcurrido dentro de lo simulado (días, horas, minutos)', () => {
    montarEncabezado();
    expect(bloque('Fecha y hora simulada')).toContain('1 d 02 h 03 m');
    expect(bloque('Fecha y hora simulada')).toContain('simulados');
  });

  it('C37 · el tiempo simulado transcurrido incluye los segundos', () => {
    montarEncabezado();
    expect(bloque('Fecha y hora simulada')).toMatch(/04 s simulados/);
  });

  it('C38 · muestra el tiempo real transcurrido (mm:ss / h:mm:ss) y el restante estimado', () => {
    montarEncabezado();
    const texto = bloque('Fecha y hora real');
    expect(texto).toContain('08:30 transcurrido');
    // Restante: (5 d − simulado) / k = (120 h − 26 h 03 m 04 s) / 180 ≈ 31:19.
    expect(texto).toMatch(/quedan ~31:\d{2}/);
  });

  it('C39 · los tiempos están juntos en un bloque fijo de la fila flotante del mapa, con el reloj simulado destacado', () => {
    const hueco = document.body.appendChild(document.createElement('div'));
    try {
      montarEncabezado(hueco);
      const tiempos = within(hueco);
      ['Fecha y hora simulada', 'Fecha y hora real'].forEach((nombre) => expect(tiempos.getByRole('group', { name: nombre })).toBeTruthy());
      // El reloj simulado usa el mayor tamaño del bloque (14 px frente a 11–13 px), alineado con Operación diaria.
      expect(tiempos.getByText('02:03:04').classList.contains('text-title-sm')).toBe(true);
      // Y el avance de la corrida en días, en la franja.
      expect(screen.getByRole('progressbar', { name: 'Avance de la corrida' }).getAttribute('aria-valuenow')).toBe('22');
    } finally {
      hueco.remove();
    }
  });
});

describe('Rúbrica · nivel de uso de la flota total', () => {
  const datos = datosRubrica();

  it('C40 · el resumen muestra la flota en números y porcentaje (en ruta / total, saturación)', () => {
    renderConDatos(<ResumenOperacion onSeleccionar={() => {}} />, datos);
    expect(screen.getByText('Unidades en ruta').parentElement!.parentElement!.textContent).toContain('2 / 4');
    expect(screen.getByText('Saturación de la flota').parentElement!.parentElement!.textContent).toContain('50 %');
  });

  it('C40 · la pestaña Flota muestra el porcentaje en ruta y la carga a bordo por tipo', () => {
    renderConDatos(<EstadoFlota onSeleccionar={() => {}} />, datos);
    expect(screen.getByText(/Estado de la flota · 4 unidades/).parentElement!.textContent).toContain('50 % en ruta');
    expect(screen.getByRole('meter', { name: 'Carga a bordo de auto' }).getAttribute('aria-valuenow')).toBe('83');
    expect(screen.getByRole('meter', { name: 'Carga a bordo de moto' }).getAttribute('aria-valuenow')).toBe('100');
  });

  it('C41 · la carga de la flota usa semáforo: ámbar para autos (83 %) y rojo para motos (100 %)', () => {
    renderConDatos(<EstadoFlota onSeleccionar={() => {}} />, datos);
    const relleno = (nombre: string) => screen.getByRole('meter', { name: nombre }).firstElementChild!.className;
    expect(relleno('Carga a bordo de auto')).toContain('bg-[#C77700]');
    expect(relleno('Carga a bordo de moto')).toContain('bg-[#B91C1C]');
    // La barra segmentada por estado tiene su texto alternativo con las cantidades.
    expect(screen.getByRole('img', { name: /en ruta/ }).getAttribute('aria-label')).toBe('2 en ruta, 1 disponibles, 1 averiadas');
  });
});

describe('Rúbrica · C16 · presentación de los tiempos', () => {
  it('los tiempos van en dos pares, simulado y real, como el reloj de Operación: la hora simulada destaca sobre el resto', () => {
    montarEncabezado();
    const simulado = within(screen.getByRole('region', { name: 'Simulado' }));
    const real = within(screen.getByRole('region', { name: 'Real' }));
    expect(simulado.getByText('Simulación')).toBeTruthy();
    expect(real.getByText('Real')).toBeTruthy();
    // Etiqueta 11 px < hora real 12 px < hora simulada 14 px; el día y los transcurridos, en texto de 11 px (sin insignias).
    expect(simulado.getByText('Simulación').closest('.text-caption')).toBeTruthy();
    expect(simulado.getByText('02:03:04').classList.contains('text-title-sm')).toBe(true);
    expect(real.getByText(/^\d{2}:\d{2}:\d{2}$/).classList.contains('text-body-sm')).toBe(true);
    expect(simulado.getByText('Día 2 de 5').classList.contains('text-caption')).toBe(true);
    expect(simulado.getByText(/1 d 02 h/).classList.contains('text-caption')).toBe(true);
    expect(screen.queryByText('Incidencia')).toBeNull();
  });
});
