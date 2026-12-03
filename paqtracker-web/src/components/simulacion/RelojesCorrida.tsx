import React from 'react';
import { Clock } from 'lucide-react';
import { RelojReal } from '../layout/RelojReal';
import { Insignia } from '../ui';
import { cn } from '../../lib/clases';
import { formatearCronometro, formatearDiasHoras, formatearFechaLarga } from '../../lib/formato';

// Tiempos de la corrida (C12–C16): dos pares, simulado y real, con la fecha-hora y su transcurrido juntos.
// Misma altura (`h-10`) y escala compacta que `RelojesBarra` en Operación diaria, conservando la jerarquía de
// tamaños (C16): etiqueta 11 px < transcurrido 12 px < fecha-hora real 13 px < fecha-hora simulada 14 px.
const ETIQUETA = 'text-caption leading-3 font-medium text-neutral-600';
const TRANSCURRIDO = 'tabular-nums text-body-sm leading-4 font-medium text-neutral-900';
const HORA_REAL = 'tabular-nums text-body leading-4 font-medium text-neutral-900';
const HORA_SIMULADA = 'tabular-nums text-title-sm leading-4';

const Bloque: React.FC<{ etiqueta: string; className?: string; children: React.ReactNode }> = ({ etiqueta, className, children }) => (
  <div className={cn('flex min-w-0 flex-col justify-center gap-0.5 whitespace-nowrap', className)}>
    <span className={ETIQUETA}>{etiqueta}</span>
    {children}
  </div>
);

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
  /** Sin hueco en la barra superior: se muestran todos los bloques y pueden pasar a otra línea. */
  enLinea?: boolean;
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
}) => (
  <div
    role="group"
    aria-label="Tiempos de la corrida"
    className={cn(
      'flex shrink-0 items-stretch rounded-control border border-neutral-200 bg-superficie shadow-xs',
      enLinea ? 'flex-wrap' : 'h-10',
    )}
  >
    <section aria-label="Simulado" className="flex items-center gap-3.5 pl-3 pr-3.5 max-sm:px-2.5">
      <Clock className="size-4 shrink-0 text-primary-600 max-sm:hidden" aria-hidden="true" />
      <Bloque etiqueta={colapso ? 'Instante del colapso' : 'Fecha y hora simulada'}>
        <span className="flex items-center gap-2">
          <span className={cn(HORA_SIMULADA, colapso ? 'text-critical-600' : 'text-neutral-900')}>{formatearFechaLarga(relojSimulado)}</span>
          <Insignia
            tono={colapso ? 'critical' : 'primary'}
            contorno={colapso}
            className={cn('py-0 leading-4 tabular-nums', !enLinea && 'max-xl:hidden')}
          >
            {colapso || sinHorizonteFijo ? `Día simulado ${dia}` : `Día ${dia} de ${diasTotales}`}
          </Insignia>
        </span>
      </Bloque>
      <span className={cn('my-2 w-px shrink-0 self-stretch bg-neutral-200', !enLinea && 'max-lg:hidden')} aria-hidden="true" />
      <Bloque etiqueta="Tiempo simulado transcurrido" className={!enLinea ? 'max-lg:hidden' : undefined}>
        <span className={TRANSCURRIDO}>{formatearDiasHoras(simuladoMs, true)}</span>
      </Bloque>
    </section>
    {/* El par real es el primero en salir de la barra cuando falta ancho; sigue en el detalle de la franja. */}
    <span
      className={cn('my-2 w-px shrink-0 self-stretch bg-neutral-200', enLinea ? 'block' : 'hidden min-[1440px]:block')}
      aria-hidden="true"
    />
    <section
      aria-label="Real"
      className={cn('items-center gap-3.5 px-3.5 max-sm:px-2.5', enLinea ? 'flex' : 'hidden min-[1440px]:flex')}
    >
      <Bloque etiqueta="Fecha y hora real">
        <RelojReal className={HORA_REAL} />
      </Bloque>
      <span className="my-2 w-px shrink-0 self-stretch bg-neutral-200" aria-hidden="true" />
      <Bloque etiqueta={colapso || terminada ? 'Tiempo real / Estado' : sinHorizonteFijo ? 'Tiempo real transcurrido' : 'Tiempo real transcurrido / Restante'}>
        <span className={TRANSCURRIDO}>
          {formatearCronometro(transcurridoRealMs)}
          <span className="font-normal text-neutral-700">
            {' · '}
            {colapso || terminada ? 'terminada' : sinHorizonteFijo ? 'hasta el colapso' : `~${formatearCronometro(restanteRealMs)} restante`}
          </span>
        </span>
      </Bloque>
    </section>
  </div>
);
