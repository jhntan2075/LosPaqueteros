import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { guardarPreferencia, leerPreferencia } from '../../lib/preferencias';

// Envoltorio de la tarjeta de tiempos que flota sobre el mapa. Cubre una esquina del mapa (172–208 px): con el
// panel derecho abierto o en pantallas medianas puede estorbar, así que se pliega a una píldora de una línea
// (la hora principal y la conexión) y se recuerda por navegador. Control del usuario (heurística 3 de Nielsen).

export const CLAVE_TIEMPOS_PLEGADOS = 'paqtracker.tiemposPlegados';

interface TarjetaTiemposProps {
  /** Lo que queda a la vista cuando está plegada: la hora principal y la conexión. */
  resumen: React.ReactNode;
  children: React.ReactNode;
}

export const TarjetaTiempos: React.FC<TarjetaTiemposProps> = ({ resumen, children }) => {
  const [plegada, setPlegada] = useState(() => leerPreferencia(CLAVE_TIEMPOS_PLEGADOS));
  const fijar = (valor: boolean) => {
    setPlegada(valor);
    guardarPreferencia(CLAVE_TIEMPOS_PLEGADOS, valor);
  };

  if (plegada) {
    return (
      <button
        type="button"
        onClick={() => fijar(false)}
        aria-expanded={false}
        title="Mostrar los relojes"
        className="flex h-8 items-center gap-2 rounded-full border border-neutral-200 bg-superficie pl-3 pr-2 text-body-sm font-semibold tabular-nums text-neutral-900 shadow-xs hover:bg-neutral-50"
      >
        <span className="sr-only">Mostrar los relojes. </span>
        {resumen}
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-neutral-500" />
      </button>
    );
  }
  return (
    <div className="relative">
      {children}
      <button
        type="button"
        onClick={() => fijar(true)}
        aria-expanded
        aria-label="Plegar los relojes"
        title="Plegar los relojes"
        className="absolute bottom-1 right-1 flex size-6 items-center justify-center rounded-control text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ChevronUp aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
};
