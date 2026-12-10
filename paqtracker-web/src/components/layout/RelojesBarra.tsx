import React from 'react';
import { Clock } from 'lucide-react';
import { useAhora } from '../../hooks/useAhora';
import { formatearFechaLarga } from '../../lib/formato';

// Relojes de la operación: el de la operación día a día y el real del equipo, en una sola pieza.
// Misma lectura que el encabezado de la corrida en Simulación (etiqueta arriba, valor abajo): la hora
// destaca y la fecha la acompaña en la línea de la etiqueta. El reloj de la operación manda; el real es
// referencia y se oculta en pantallas angostas.
// Ya no vive en una barra superior: se pinta donde haya sitio (ver TiemposOperacion).

/**
 * Etiqueta + fecha arriba, hora abajo. El " · " oculto deja la lectura "28 oct 2026 · 15:04:05". `detalle` va bajo la
 * hora: el turno y, debajo de él, el estado de la conexión (dice si ese reloj sigue en vivo).
 */
export const Reloj: React.FC<{
  etiqueta: string;
  fecha: string;
  hora: string;
  principal?: boolean;
  detalle?: React.ReactNode;
  /** Etiqueta y hora en rojo (la simulación en el instante del colapso). */
  critico?: boolean;
}> = ({ etiqueta, fecha, hora, principal = false, detalle, critico = false }) => (
  <span className="flex min-w-0 flex-1 flex-col justify-center">
    <span className="whitespace-nowrap text-caption text-neutral-500">
      <span className={`font-semibold uppercase tracking-wide ${critico ? 'text-critical-700' : 'text-neutral-600'}`}>{etiqueta}</span> {fecha}
      <span className="sr-only"> · </span>
    </span>
    <span
      className={
        principal
          ? `text-title-sm leading-4 tabular-nums ${critico ? 'text-critical-600' : 'text-neutral-900'}`
          : 'text-body-sm font-medium leading-4 tabular-nums text-neutral-700'
      }
    >
      {hora}
    </span>
    {detalle}
  </span>
);

interface RelojesBarraProps {
  /** Reloj de la operación día a día, en el mismo formato que el real: "8 nov 2026 · 22:38:12". */
  operacion: string;
  /**
   * Tarjeta vertical: el reloj real va debajo del de la operación. Es la forma que flota sobre el borde izquierdo del
   * mapa, donde ocupa poco ancho. Sin esto, van uno al lado del otro.
   */
  apilado?: boolean;
  /** Solo apilado: turno vigente, bajo el reloj de la operación (se deriva de él). */
  turno?: string;
  /** Solo apilado: estado de la conexión, bajo el turno (dice si el reloj de la operación llega en vivo). */
  conexion?: React.ReactNode;
}

export const RelojesBarra: React.FC<RelojesBarraProps> = ({ operacion, apilado = false, turno, conexion }) => {
  const ahora = useAhora();
  const [fechaOperacion, horaOperacion = ''] = operacion.split(' · ');
  const [fechaReal, horaReal] = formatearFechaLarga(ahora).split(' · ');
  if (apilado) {
    return (
      <div className="flex w-44 shrink-0 flex-col rounded-card border border-neutral-200 bg-superficie shadow-xs">
        <div role="group" aria-label="Reloj de la operación día a día" title="Reloj de la operación día a día" className="flex items-start gap-2 px-3 py-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-primary-600" aria-hidden="true" />
          <Reloj
            etiqueta="Operación"
            fecha={fechaOperacion}
            hora={horaOperacion}
            principal
            detalle={
              (turno || conexion) && (
                <span className="mt-1 flex flex-col items-start gap-1">
                  {turno && <span className="whitespace-nowrap text-caption text-neutral-600">Turno {turno}</span>}
                  {conexion}
                </span>
              )
            }
          />
        </div>
        <span className="h-px bg-neutral-200" aria-hidden="true" />
        <div role="group" aria-label="Fecha y hora real" title="Fecha y hora real del equipo" className="flex items-start gap-2 py-2 pl-3 pr-8">
          <Clock className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
          <Reloj etiqueta="Real" fecha={fechaReal} hora={horaReal} />
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-10 shrink-0 items-stretch rounded-control border border-neutral-200 bg-superficie shadow-xs">
      <div role="group" aria-label="Reloj de la operación día a día" title="Reloj de la operación día a día" className="flex items-center gap-2 pl-2.5 pr-3">
        <Clock className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
        <Reloj etiqueta="Operación" fecha={fechaOperacion} hora={horaOperacion} principal />
      </div>
      <span className="my-2 hidden w-px bg-neutral-200 md:block" aria-hidden="true" />
      <div role="group" aria-label="Fecha y hora real" title="Fecha y hora real del equipo" className="hidden items-center px-3 md:flex">
        <Reloj etiqueta="Real" fecha={fechaReal} hora={horaReal} />
      </div>
    </div>
  );
};
