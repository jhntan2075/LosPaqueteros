import React from 'react';
import { ChevronRight } from 'lucide-react';

// Botón externo para plegar el panel flotante hacia la derecha: vive pegado al borde izquierdo del card,
// alineado en la zona superior-alta (bajo los indicadores superiores del mapa y lejos del bloque de zoom)
// para no quitar espacio horizontal a las cinco pestañas ni chocar con otros controles.

interface LenguetaPanelProps {
  etiqueta: string;
  titulo: string;
  onClick: () => void;
}

export const LenguetaPanel: React.FC<LenguetaPanelProps> = ({ etiqueta, titulo, onClick }) => (
  <button
    type="button"
    data-lengueta="derecho"
    onClick={onClick}
    aria-label={etiqueta}
    title={titulo}
    className="absolute right-full top-12 z-10 -mr-px flex h-11 w-6 cursor-pointer items-center justify-center rounded-l-control border border-r-0 border-primary-600/30 bg-superficie text-neutral-600 shadow-xs transition-colors hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
  >
    <ChevronRight className="size-4" aria-hidden="true" />
  </button>
);
