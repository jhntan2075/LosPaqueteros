import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock } from 'lucide-react';
import { cn } from '../../lib/clases';
import { guardarPreferencia } from '../../lib/preferencias';

// Envoltorio de la tarjeta de tiempos que flota sobre el mapa. Cubre una esquina del mapa (172–208 px): con el
// panel derecho abierto o en pantallas medianas puede estorbar, así que se pliega y se recuerda por navegador.
// Plegada es solo un reloj (no tapa el mapa); al pasar el mouse o con el foco se extiende y muestra la hora y la
// conexión, como el buscador; con clic se despliega la tarjeta. Control del usuario (heurística 3 de Nielsen).

export const CLAVE_TIEMPOS_PLEGADOS = 'paqtracker.tiemposPlegados';

/** La preferencia guardada; sin ella, la de la pantalla. */
function leerPlegada(porDefecto: boolean): boolean {
  try {
    const guardado = localStorage.getItem(CLAVE_TIEMPOS_PLEGADOS);
    return guardado === null ? porDefecto : guardado === '1';
  } catch {
    return porDefecto;
  }
}

interface TarjetaTiemposProps {
  /** Lo que se ve al pasar el mouse sobre el reloj plegado: la hora principal y la conexión. */
  resumen: React.ReactNode;
  /** Estado de la conexión: sin ella, el reloj plegado lleva un punto rojo (se ve sin pasar el mouse). */
  conectado?: boolean;
  /** Cómo empieza si el navegador no recuerda otra cosa (la corrida empieza plegada para dejar libre el mapa). */
  plegadaPorDefecto?: boolean;
  children: React.ReactNode;
}

export const TarjetaTiempos: React.FC<TarjetaTiemposProps> = ({ resumen, conectado = true, plegadaPorDefecto = false, children }) => {
  const [plegada, setPlegada] = useState(() => leerPlegada(plegadaPorDefecto));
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
        data-relojes-plegados
        className="group flex h-9 min-w-9 items-center rounded-full border border-neutral-200 bg-superficie px-2 text-body-sm font-semibold tabular-nums text-neutral-900 shadow-xs hover:bg-neutral-50"
      >
        <span className="relative flex size-5 shrink-0 items-center justify-center">
          <Clock aria-hidden="true" className="size-4 text-primary-600" />
          {!conectado && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-critical-600 ring-2 ring-superficie" />}
        </span>
        <span className="sr-only">Mostrar los relojes. </span>
        {/* Oculto a la vista hasta pasar el mouse o enfocar; el lector de pantalla lo lee siempre. */}
        <span
          data-resumen-relojes
          className={cn(
            'flex max-w-0 items-center gap-2 overflow-hidden whitespace-nowrap opacity-0',
            'group-hover:ml-2 group-hover:max-w-xs group-hover:opacity-100 group-focus-visible:ml-2 group-focus-visible:max-w-xs group-focus-visible:opacity-100',
            'motion-safe:transition-[max-width,opacity,margin] motion-safe:duration-200 ease-out',
          )}
        >
          {resumen}
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-neutral-500" />
        </span>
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
