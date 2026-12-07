import React from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/clases';

// Botón de cerrar de avisos, píldoras y snackbars: mismo ícono, forma y tamaño en todos. 24 px con puntero y 40 px
// en pantallas táctiles estrechas. La etiqueta es obligatoria: dice qué se cierra («Cerrar aviso de conexión»).

export type TonoBotonCerrar = 'neutro' | 'advertencia' | 'critico' | 'inverso';

const TONOS: Record<TonoBotonCerrar, string> = {
  neutro: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
  advertencia: 'text-warn-700 hover:bg-warn-500/15',
  critico: 'text-critical-600 hover:bg-critical-600/10',
  // Sobre el fondo `inverso` del snackbar, que es oscuro en el tema claro y claro en el oscuro.
  inverso: 'text-neutral-300 hover:bg-sobre-inverso/10 hover:text-sobre-inverso',
};

interface BotonCerrarProps {
  etiqueta: string;
  onClick: () => void;
  /** Texto del tooltip; por defecto «Cerrar». */
  titulo?: string;
  tono?: TonoBotonCerrar;
  className?: string;
}

export const BotonCerrar: React.FC<BotonCerrarProps> = ({ etiqueta, onClick, titulo = 'Cerrar', tono = 'neutro', className }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={etiqueta}
    title={titulo}
    className={cn('inline-flex size-6 shrink-0 items-center justify-center rounded-control transition-colors max-sm:size-10', TONOS[tono], className)}
  >
    <X aria-hidden="true" className="size-3.5" />
  </button>
);
