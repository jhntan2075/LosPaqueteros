import React from 'react';
import { ChevronRight } from 'lucide-react';

// Botón para ocultar el panel del mapa: una pestaña pequeña pegada a su borde, con la misma superficie, línea,
// radio y sombra que los demás controles, y una sola flecha hacia donde se va el panel. Fuera de la barra de
// pestañas, para no competir con ellas. Va a media altura y, si el mapa es bajo, sube lo justo para quedar sobre
// la columna de zoom (279 px desde abajo, 8 de aire y sus 48 de alto).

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
    className="absolute right-full top-[max(0px,min(calc(50%_-_24px),calc(100%_-_335px)))] z-30 flex h-12 w-6 cursor-pointer items-center justify-center rounded-l-control border border-r-0 border-neutral-200 bg-superficie text-neutral-600 shadow-xs transition-colors hover:bg-neutral-50 hover:text-neutral-900"
  >
    <ChevronRight className="size-4" aria-hidden="true" />
  </button>
);
