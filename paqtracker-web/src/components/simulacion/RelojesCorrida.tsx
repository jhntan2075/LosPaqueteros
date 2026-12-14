import React from 'react';
import { Clock } from 'lucide-react';
import { Reloj } from '../layout/RelojesBarra';
import { useAhora } from '../../hooks/useAhora';
import { cn } from '../../lib/clases';
import { formatearCronometro, formatearDiasHoras, formatearFechaLarga } from '../../lib/formato';

// Tiempos de la corrida (C35–C39, C16): la misma pieza que el reloj de Operación día a día (`RelojesBarra`), para que
// las dos pantallas se lean igual. Dos pares, simulado y real: etiqueta en mayúsculas con la fecha, la hora debajo
// (la simulada es la más destacada) y, en texto, lo que la acompaña: el día de la corrida y el tiempo transcurrido.
// Sin insignias ni conexión: la conexión vive en la barra de la simulación, siempre a la vista.

/** Línea de detalle bajo la hora, como «Turno 07:00–15:00» en Operación. */
const DETALLE = 'text-caption tabular-nums text-neutral-600';
/** El transcurrido es un dato pedido (C37, C38): un punto más oscuro que el resto del detalle. */
const TRANSCURRIDO = 'text-caption font-medium tabular-nums text-neutral-900';

interface RelojesCorridaProps {
  colapso: boolean;
  /** Completada o detenida: la corrida ya no avanza. */
  terminada: boolean;
  /** "Hasta el colapso": sin duración fijada, no hay restante ni día sobre el total. */
  sinHorizonteFijo: boolean;
  relojSimulado: Date;
  simuladoMs: number;
  dia: number;
  diasTotales: number;
  transcurridoRealMs: number;
  restanteRealMs: number;
  /** Sin hueco sobre el mapa (celular): los dos relojes uno al lado del otro, pueden pasar a otra línea. */
  enLinea?: boolean;
  /**
   * Tarjeta vertical: el reloj real debajo del simulado. Es la forma que flota sobre el borde izquierdo del mapa o se
   * abre desde la barra de la simulación.
   */
  apilado?: boolean;
  /** Clases del contenedor apilado. */
  className?: string;
}

export const RelojesCorrida: React.FC<RelojesCorridaProps> = ({
  colapso,
  terminada,
  sinHorizonteFijo,
  relojSimulado,
  simuladoMs,
  dia,
  diasTotales,
  transcurridoRealMs,
  restanteRealMs,
  enLinea = false,
  apilado = false,
  className,
}) => {
  const ahora = useAhora();
  const [fechaSimulada, horaSimulada = ''] = formatearFechaLarga(relojSimulado).split(' · ');
  const [fechaReal, horaReal = ''] = formatearFechaLarga(ahora).split(' · ');
  const textoDia = colapso
    ? `Colapsó el día simulado ${dia}`
    : sinHorizonteFijo
      ? `Día simulado ${dia} · sin fecha de fin`
      : `Día ${dia} de ${diasTotales}`;
  const textoRestante = colapso || terminada ? 'terminada' : sinHorizonteFijo ? 'hasta el colapso' : `quedan ~${formatearCronometro(restanteRealMs)}`;

  const simulado = (
    <div role="group" aria-label="Fecha y hora simulada" className="flex items-start gap-2 px-3 py-2">
      <Clock className={cn('mt-0.5 size-4 shrink-0', colapso ? 'text-critical-600' : 'text-primary-600')} aria-hidden="true" />
      <Reloj
        etiqueta={colapso ? 'Colapso' : 'Simulación'}
        fecha={fechaSimulada}
        hora={horaSimulada}
        principal
        critico={colapso}
        detalle={
          <span className="mt-1 flex flex-col items-start gap-0.5">
            <span className={cn(DETALLE, 'whitespace-nowrap')}>{textoDia}</span>
            <span className={cn(TRANSCURRIDO, 'whitespace-nowrap')}>{formatearDiasHoras(simuladoMs, true)} simulados</span>
          </span>
        }
      />
    </div>
  );
  const real = (
    <div role="group" aria-label="Fecha y hora real" title="Fecha y hora real del equipo" className={cn('flex items-start gap-2 py-2 pl-3', apilado ? 'pr-8' : 'pr-3')}>
      <Clock className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden="true" />
      <Reloj
        etiqueta="Real"
        fecha={fechaReal}
        hora={horaReal}
        detalle={
          <span className="mt-1 flex flex-col items-start gap-0.5">
            <span className={cn(TRANSCURRIDO, 'flex flex-wrap items-baseline gap-x-1')}>
              <span className="whitespace-nowrap">{formatearCronometro(transcurridoRealMs)} transcurrido</span>{' '}
              <span className="whitespace-nowrap font-normal text-neutral-600">· {textoRestante}</span>
            </span>
          </span>
        }
      />
    </div>
  );

  return (
    <div
      role="group"
      aria-label="Tiempos de la corrida"
      className={cn(
        'flex shrink-0 rounded-card border border-neutral-200 bg-superficie shadow-xs',
        apilado ? 'w-max min-w-52 max-w-[calc(100vw-2rem)] flex-col' : cn('items-stretch', enLinea && 'flex-wrap'),
        className,
      )}
    >
      <section aria-label="Simulado">{simulado}</section>
      <span className={apilado ? 'h-px bg-neutral-200' : 'my-2 w-px shrink-0 self-stretch bg-neutral-200'} aria-hidden="true" />
      <section aria-label="Real">{real}</section>
    </div>
  );
};
