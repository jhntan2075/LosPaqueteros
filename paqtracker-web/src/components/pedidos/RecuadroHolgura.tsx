import React from 'react';
import { cn } from '../../lib/clases';
import { NOMBRE_HOLGURA, RANGO_HOLGURA } from '../../config/glosario';
import { formatearTiempoRestante } from '../../lib/formato';
import type { NivelHolgura } from '../../types/pedidos';
import { COLOR_HOLGURA } from './estilos';
import { PuntoHolgura } from './iconos';

// Recuadro del tiempo restante / anticipación de entrega en el detalle de un pedido (Operación y Pedidos).
// Muestra la duración en palabras ("7 h 40 min", nunca "07:40") para que no se confunda con una hora del reloj.

const BORDE_NIVEL: Record<NivelHolgura, string> = {
  ROJO: 'border-critical-600',
  AMBAR: 'border-warn-500',
  VERDE: 'border-ok-600',
  CERRADO: 'border-neutral-300',
};

interface RecuadroHolguraProps {
  nivel: NivelHolgura;
  holguraMinutos: number;
  plazoHoras: number;
  /** true si se midió contra la llegada estimada (cuánto antes o después del plazo llega). */
  alLlegar?: boolean;
  className?: string;
}

export const RecuadroHolgura: React.FC<RecuadroHolguraProps> = ({ nivel, holguraMinutos, plazoHoras, alLlegar = false, className }) => {
  const fraccion = holguraMinutos / (plazoHoras * 60);
  const etiqueta = alLlegar
    ? holguraMinutos < 0
      ? 'Retraso estimado al llegar'
      : 'Tiempo antes del plazo'
    : holguraMinutos < 0
      ? 'Plazo vencido hace'
      : 'Tiempo restante para entregar';
  return (
    <div className={cn('border rounded-control px-3 py-2 flex items-center justify-between gap-3', BORDE_NIVEL[nivel], className)}>
      <div className="flex flex-col">
        <span className="flex items-center gap-2 font-sans text-body-sm text-neutral-600">
          <PuntoHolgura nivel={nivel} /> {etiqueta}
        </span>
        <span className={`tabular-nums text-kpi ${COLOR_HOLGURA[nivel]}`}>{formatearTiempoRestante(holguraMinutos)}</span>
      </div>
      <div className="flex flex-col items-end text-body-sm">
        <span className={`tabular-nums ${COLOR_HOLGURA[nivel]}`}>
          {nivel === 'CERRADO' ? 'Entrega completada' : `${Math.round(fraccion * 100)} % del plazo total`}
        </span>
        <span className="font-sans text-neutral-600">
          {NOMBRE_HOLGURA[nivel]}
          {nivel !== 'CERRADO' && ` · ${RANGO_HOLGURA[nivel]}`}
        </span>
      </div>
    </div>
  );
};
