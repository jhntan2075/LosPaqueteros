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

  it('columna: bloques con título, pausa con texto y, hasta el colapso, el día en grande sin barra de avance falsa', () => {
    renderizar({ disposicion: 'columna', onAlternarPausa: vi.fn(async () => {}), onCambiarVelocidad: vi.fn(async () => {}) });
    const columna = within(screen.getByRole('region', { name: 'Controles de la simulación' }));
    for (const bloque of ['Avance', 'Velocidad', 'Tiempo']) expect(columna.getByRole('region', { name: bloque })).toBeTruthy();
    expect(columna.getByRole('button', { name: 'Pausar la simulación' }).textContent).toContain('Pausar');
    expect(columna.getByText('Día 298')).toBeTruthy();
    expect(columna.getByText('Sin horizonte fijo · corre hasta el colapso')).toBeTruthy();
    expect(columna.queryByRole('progressbar')).toBeNull();
    expect(columna.getByRole('status', { name: /sin horizonte fijo/ })).toBeTruthy();
    expect(columna.getByText(/aplica a todos los que la ven/)).toBeTruthy();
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

  it('con hueco sobre el mapa los tiempos van allí, en una tarjeta con los cuatro bloques uno bajo otro, y no en la franja', () => {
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
      const tarjeta = within(hueco).getByRole('group', { name: 'Tiempos de la corrida' });
      expect(tarjeta.className).toContain('flex-col');
      // Los cuatro bloques, uno bajo otro, sin que ninguno se esconda por el ancho.
      ['Fecha y hora simulada', 'Tiempo simulado transcurrido', 'Fecha y hora real', 'Tiempo real transcurrido / Restante'].forEach((etiqueta) =>
        expect(within(tarjeta).getByText(etiqueta).closest('[class*="hidden"]')).toBeNull(),
      );
      expect(tarjeta.querySelector('.flex-row, .items-stretch')).toBeNull();
      expect(within(tarjeta).getByText('Conectado')).toBeTruthy();
      // La conexión acompaña al reloj simulado (dice si llega en vivo), al final de su bloque como en Operación; no al real.
      const simulado = within(hueco).getByRole('region', { name: 'Simulado' });
      expect(within(simulado).getByText('Conectado')).toBeTruthy();
      expect(within(within(hueco).getByRole('region', { name: 'Real' })).queryByText('Conectado')).toBeNull();
      const transcurrido = simulado.querySelector('.tabular-nums.text-body-sm')!;
      expect(transcurrido.compareDocumentPosition(within(simulado).getByText('Conectado')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

describe('EncabezadoCorrida · header flotante', () => {
  afterEach(() => localStorage.clear());

  it('es una tarjeta con margen, bordes redondeados y sombra que ocupa el ancho, con su color de modo', () => {
    const { container } = renderizar({ escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: DIA_MS });
    const barra = container.querySelector<HTMLElement>('[data-franja="modo"]')!;
    expect(barra.className).toContain('rounded-card');
    expect(barra.className).toContain('shadow-xs');
    expect(barra.className).toContain('bg-primary-600');
    // El margen lo da el contenedor, que queda en la página (no flota sobre el mapa).
    expect(barra.parentElement!.className).toContain('px-3');
    expect(barra.parentElement!.className).toContain('pt-3');
    expect(barra.closest('[class*="absolute"]')).toBeNull();
  });

  it('en el colapso conserva el rojo y plegada sigue siendo una tarjeta delgada con título, estado y avance', () => {
    const { container } = renderizar({ estado: 'COLAPSO', escenario: 'SIMULACION_PERIODO', diasTotales: 5, simuladoMs: DIA_MS });
    expect(container.querySelector('[data-franja="modo"]')!.className).toContain('bg-critical-600');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar la barra de la simulación' }));
    const plegada = container.querySelector<HTMLElement>('[data-franja="modo"]')!;
    expect(plegada.hasAttribute('data-plegada')).toBe(true);
    expect(plegada.className).toContain('rounded-card');
    expect(plegada.className).toContain('shadow-xs');
    expect(plegada.textContent).toContain('20 %');
  });
});

describe('EncabezadoCorrida · conexión en los tiempos', () => {
  it('también con la corrida terminada la tarjeta muestra el estado de la conexión, en el bloque simulado', () => {
    const hueco = document.body.appendChild(document.createElement('div'));
    try {
      render(
        <ContextoRanuraRelojes.Provider value={hueco}>
          <EncabezadoCorrida
            escenario="SIMULACION_PERIODO"
            estado="COMPLETADA"
            inicio={INICIO}
            relojSimulado={INICIO}
            simuladoMs={5 * DIA_MS}
            diasTotales={5}
            transcurridoRealMs={0}
            factorAceleracion={180}
            marcas={[]}
            conectado={false}
            onDetener={async () => true}
            onSalir={() => {}}
            onVerInforme={() => {}}
          />
        </ContextoRanuraRelojes.Provider>,
      );
      expect(within(within(hueco).getByRole('region', { name: 'Simulado' })).getByText('Sin conexión')).toBeTruthy();
    } finally {
      hueco.remove();
    }
  });
});
