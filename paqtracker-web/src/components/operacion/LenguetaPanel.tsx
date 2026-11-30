import React from 'react';
import { ChevronsRight } from 'lucide-react';

// Solapa para ocultar el panel de Operación: sale 26 px de su borde hacia el mapa, se funde con él y dice lo que
// hace. Así el botón no compite con las pestañas. Va algo por encima de la media altura y, si el mapa es bajo, sube
// lo justo para quedar sobre la columna de zoom (279 px desde abajo, 8 de aire y sus 100 de alto).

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
    className="group absolute right-full top-[max(0px,min(30%,calc(100%_-_387px)))] z-30 h-[100px] w-[26px] text-neutral-700 outline-none"
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 26 100"
      className="absolute inset-0 h-full w-full fill-superficie stroke-neutral-200 group-hover:fill-primary-50 group-hover:stroke-info-600 group-focus-visible:stroke-primary-600 group-focus-visible:stroke-2"
    >
      <path d="M26 .5C26 12 18 12 10 15.5C3 18.5 1 23 1 31V69C1 77 3 81.5 10 84.5C18 88 26 88 26 99.5" />
    </svg>
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5">
      <ChevronsRight className="size-3.5" aria-hidden="true" />
      <span className="rotate-180 text-body-sm font-semibold leading-3 [writing-mode:vertical-rl]">Ocultar</span>
    </span>
  </button>
);
