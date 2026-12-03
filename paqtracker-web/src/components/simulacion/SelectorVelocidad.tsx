import React from 'react';
import { VELOCIDADES } from '../../config/velocidad';
import { cn } from '../../lib/clases';

interface SelectorVelocidadProps {
  /** Factor k elegido. */
  valor: number;
  onCambiar: (factor: number) => void;
  /** Nombre del grupo para lectores de pantalla. */
  etiqueta?: string;
  /** Mientras el servidor no confirma el cambio o sin conexión. */
  deshabilitado?: boolean;
  /** Botones más bajos, para el encabezado de la corrida. */
  compacto?: boolean;
  className?: string;
}

/** Velocidades fijas de la simulación (×180 … ×3600) como botones de un grupo; uno queda marcado. */
export const SelectorVelocidad: React.FC<SelectorVelocidadProps> = ({
  valor,
  onCambiar,
  etiqueta = 'Velocidad de la simulación',
  deshabilitado = false,
  compacto = false,
  className,
}) => (
  <div role="group" aria-label={etiqueta} className={cn('inline-flex gap-1 rounded-control bg-neutral-100 p-0.5', className)}>
    {VELOCIDADES.map((opcion) => {
      const marcada = opcion.factor === valor;
      return (
        <button
          key={opcion.factor}
          type="button"
          aria-pressed={marcada}
          title={opcion.ritmo}
          disabled={deshabilitado}
          onClick={() => !marcada && onCambiar(opcion.factor)}
          className={cn(
            'rounded-[5px] px-2.5 text-body-sm font-medium tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60',
            compacto ? 'h-6' : 'h-7',
            // Relleno de marca: con blanco sobre gris claro no se distinguía cuál estaba activa en el tema claro.
            marcada ? 'bg-primary-600 text-sobre-color shadow-sm' : 'text-neutral-600 hover:text-neutral-900',
          )}
        >
          {opcion.etiqueta}
        </button>
      );
    })}
  </div>
);
