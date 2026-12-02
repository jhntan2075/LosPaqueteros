import React from 'react';
import { Clock } from 'lucide-react';
import { RelojReal } from '../layout/RelojReal';
import { Insignia } from '../ui';
import { cn } from '../../lib/clases';
import { formatearCronometro, formatearDiasHoras, formatearFechaLarga } from '../../lib/formato';

// Tiempos de la corrida (C12–C16): dos pares, simulado y real, con la fecha-hora y su transcurrido juntos.
// Viven en la barra superior (como los relojes de Operación) y, si no hay hueco allí (celular), van en línea
// bajo la franja de la corrida. Jerarquía de tamaños (C16): etiqueta 11 px < transcurrido 13 px < fecha-hora
// real 14 px < fecha-hora simulada 18 px; todos son tokens de la escala (`text-caption`, `-body`, `-title-sm`, `-title`).
const ETIQUETA = 'text-caption font-medium text-neutral-600';
const TRANSCURRIDO = 'tabular-nums text-body font-medium text-neutral-900';
const HORA_REAL = 'tabular-nums text-title-sm text-neutral-900';
const HORA_SIMULADA = 'tabular-nums text-title';

const Bloque: React.FC<{ etiqueta: string; className?: string; children: React.ReactNode }> = ({ etiqueta, className, children }) => (
  <div className={cn('flex min-w-0 flex-col whitespace-nowrap', className)}>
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
    className={cn('flex shrink-0 items-stretch rounded-control border border-neutral-200 bg-superficie shadow-xs', enLinea ? 'flex-wrap' : 'h-11')}
  >
    <section aria-label="Simulado" className="flex items-center gap-3.5 px-3.5 py-0.5 max-sm:px-2.5">
      <Clock className="size-4 shrink-0 text-primary-600 max-sm:hidden" aria-hidden="true" />
      <Bloque etiqueta={colapso ? 'Instante del colapso' : 'Fecha y hora simulada'}>
        <span className="flex items-center gap-2">
          <span className={cn(HORA_SIMULADA, colapso ? 'text-critical-600' : 'text-neutral-900')}>{formatearFechaLarga(relojSimulado)}</span>
          <Insignia tono={colapso ? 'critical' : 'primary'} contorno={colapso} className={cn('tabular-nums', !enLinea && 'max-xl:hidden')}>
            {colapso || sinHorizonteFijo ? `Día simulado ${dia}` : `Día ${dia} de ${diasTotales}`}
          </Insignia>
        </span>
      </Bloque>
      <Bloque etiqueta="Tiempo simulado transcurrido" className={cn('border-l border-neutral-200 pl-3.5', !enLinea && 'max-lg:hidden')}>
        <span className={TRANSCURRIDO}>{formatearDiasHoras(simuladoMs, true)}</span>
      </Bloque>
    </section>
    {/* El par real es el primero en salir de la barra cuando falta ancho; sigue en el detalle de la franja. */}
    <section
      aria-label="Real"
      className={cn('items-center gap-3.5 border-l border-neutral-200 px-3.5 py-0.5 max-sm:px-2.5', enLinea ? 'flex' : 'hidden min-[1440px]:flex')}
    >
      <Bloque etiqueta="Fecha y hora real">
        <RelojReal className={HORA_REAL} />
      </Bloque>
      <Bloque
        etiqueta={colapso || terminada ? 'Tiempo real / Estado' : sinHorizonteFijo ? 'Tiempo real transcurrido' : 'Tiempo real transcurrido / Restante'}
        className="border-l border-neutral-200 pl-3.5"
      >
        <span className={TRANSCURRIDO}>
          {formatearCronometro(transcurridoRealMs)}
          <span className="font-normal text-neutral-600">
            {' · '}
            {colapso || terminada ? 'terminada' : sinHorizonteFijo ? 'hasta el colapso' : `~${formatearCronometro(restanteRealMs)} restante`}
          </span>
        </span>
      </Bloque>
    </section>
  </div>
);
