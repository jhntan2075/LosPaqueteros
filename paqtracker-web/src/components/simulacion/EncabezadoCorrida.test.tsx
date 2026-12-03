// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextoRanuraRelojes } from '../layout/ranuraRelojes';
import { EncabezadoCorrida } from './EncabezadoCorrida';

const DIA_MS = 24 * 3600 * 1000;
const INICIO = new Date(2026, 0, 1, 0, 0);

const renderizar = (props: Partial<React.ComponentProps<typeof EncabezadoCorrida>> = {}) =>
  render(
    <EncabezadoCorrida
      escenario="COLAPSO_LOGISTICO"
      estado="EJECUCION"
      inicio={INICIO}
      relojSimulado={new Date(INICIO.getTime() + 297 * DIA_MS)}
      simuladoMs={297 * DIA_MS}
      diasTotales={30}
      transcurridoRealMs={60_000}
      factorAceleracion={180}
      marcas={[]}
      onDetener={async () => true}
      onSalir={() => {}}
      onVerInforme={() => {}}
      {...props}
    />,
  );

afterEach(cleanup);

describe('EncabezadoCorrida', () => {
  it('hasta el colapso: no se limita a los 30 días cargados al inicio ni muestra fecha de fin', () => {
    renderizar();

    expect(screen.getAllByText('Día simulado 298').length).toBeGreaterThan(0);
    expect(screen.queryByText(/de 30/)).toBeNull();
    expect(screen.queryByText(/restante/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Detalle de la corrida' }));
    expect(screen.getByText(/sin fecha de fin/)).toBeTruthy();
  });

  it('simulación de periodo: sigue mostrando el día sobre el total', () => {
    renderizar({ escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: 2 * DIA_MS + 1 });

    expect(screen.getByText('Día 3 de 5')).toBeTruthy();
  });

  it('cambia la velocidad durante la corrida con las opciones fijas', () => {
    const onCambiarVelocidad = vi.fn(async () => {});
    renderizar({ onCambiarVelocidad });

    expect(screen.getByRole('button', { name: '×180' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '×1440' }));

    expect(onCambiarVelocidad).toHaveBeenCalledWith(1440);
  });

  it('una corrida terminada no ofrece cambiar la velocidad', () => {
    renderizar({ estado: 'COLAPSO', onCambiarVelocidad: vi.fn(async () => {}) });

    expect(screen.queryByRole('button', { name: '×1440' })).toBeNull();
  });

  it('pausa la corrida en marcha y reanuda la pausada, y lo dice en el estado', () => {
    const onAlternarPausa = vi.fn(async () => {});
    const { rerender } = renderizar({ onAlternarPausa });
    fireEvent.click(screen.getByRole('button', { name: 'Pausar la simulación' }));
    expect(onAlternarPausa).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Pausada')).toBeNull();

    rerender(
      <EncabezadoCorrida
        escenario="COLAPSO_LOGISTICO"
        estado="PAUSADA"
        inicio={INICIO}
        relojSimulado={INICIO}
        simuladoMs={0}
        diasTotales={30}
        transcurridoRealMs={0}
        factorAceleracion={180}
        marcas={[]}
        onDetener={async () => true}
        onSalir={() => {}}
        onVerInforme={() => {}}
        onCambiarVelocidad={vi.fn(async () => {})}
        onAlternarPausa={onAlternarPausa}
      />,
    );
    expect(screen.getByText('Pausada')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reanudar la simulación' })).toBeTruthy();
    // Pausada sigue activa: se puede cambiar la velocidad o detenerla.
    expect(screen.getByRole('button', { name: '×1440' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Detener simulación' })).toBeTruthy();
  });

  it('una corrida terminada no ofrece pausar ni detener, sino ver el informe', () => {
    renderizar({ estado: 'COMPLETADA', onAlternarPausa: vi.fn(async () => {}) });

    expect(screen.queryByRole('button', { name: /Pausar|Reanudar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Detener simulación' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver informe de la corrida' })).toBeTruthy();
  });

  it('volver al listado es un enlace de regreso, aparte de las acciones de la corrida', () => {
    const onSalir = vi.fn();
    renderizar({ onSalir });
    fireEvent.click(screen.getByRole('button', { name: 'Volver al listado de simulaciones' }));
    expect(onSalir).toHaveBeenCalledTimes(1);
  });

  it('el detalle se cierra con Escape', () => {
    renderizar();
    fireEvent.click(screen.getByRole('button', { name: 'Detalle de la corrida' }));
    expect(screen.getByRole('dialog', { name: 'Detalle de la corrida' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Detalle de la corrida' })).toBeNull();
  });

  it('con hueco en la barra superior los relojes van allí y no en la franja', () => {
    const hueco = document.body.appendChild(document.createElement('div'));
    try {
      const { container } = render(
        <ContextoRanuraRelojes.Provider value={hueco}>
          <EncabezadoCorrida
            escenario="SIMULACION_PERIODO"
            estado="EJECUCION"
            inicio={INICIO}
            relojSimulado={INICIO}
            simuladoMs={0}
            diasTotales={5}
            transcurridoRealMs={0}
            factorAceleracion={180}
            marcas={[]}
            onDetener={async () => true}
            onSalir={() => {}}
            onVerInforme={() => {}}
          />
        </ContextoRanuraRelojes.Provider>,
      );
      expect(within(hueco).getByRole('region', { name: 'Simulado' })).toBeTruthy();
      expect(within(hueco).getByRole('region', { name: 'Real' })).toBeTruthy();
      expect(within(hueco).getByRole('group', { name: 'Tiempos de la corrida' }).className).toContain('h-10');
      expect(container.querySelector('[data-tiempos]')).toBeNull();
    } finally {
      hueco.remove();
    }
  });
});

describe('EncabezadoCorrida · plegar la franja', () => {
  afterEach(() => localStorage.clear());

  it('se pliega a una línea con título, estado y avance, se recuerda y se vuelve a desplegar', () => {
    renderizar({ escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: DIA_MS });
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar la barra de la simulación' }));
    const franja = document.querySelector('[data-franja="modo"]')!;
    expect(franja.hasAttribute('data-plegada')).toBe(true);
    expect(franja.textContent).toContain('20 %');
    expect(screen.queryByRole('button', { name: 'Detener simulación' })).toBeNull();

    cleanup();
    renderizar({ escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: DIA_MS });
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar la barra de la simulación' }));
    expect(screen.getByRole('button', { name: 'Detener simulación' })).toBeTruthy();
  });
});
