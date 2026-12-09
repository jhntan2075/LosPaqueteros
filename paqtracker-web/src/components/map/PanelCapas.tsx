import React from 'react';
import { X } from 'lucide-react';
import { CAPAS, type Capa } from './capas';

// Capas del mapa: qué se dibuja (rutas, unidades, destinos, bloqueos, almacenes). Panel flotante y no modal,
// separado de la leyenda: una cosa es qué se ve, otra qué significa cada símbolo.

interface PanelCapasProps {
  capas: Record<Capa, boolean>;
  onCambiarCapa: (clave: Capa) => void;
  /** Vuelve a dibujar todas las capas. */
  onMostrarTodas: () => void;
  onCerrar: () => void;
}

export const PanelCapas: React.FC<PanelCapasProps> = ({ capas, onCambiarCapa, onMostrarTodas, onCerrar }) => {
  const ocultas = CAPAS.filter(({ clave }) => !capas[clave]).length;
  return (
    <section
      aria-label="Capas"
      data-sin-zoom
      onPointerDown={(e) => e.stopPropagation()}
      className="w-[220px] min-h-0 overflow-y-auto bg-superficie border border-neutral-200 rounded-card shadow-overlay cursor-default"
    >
      <header className="h-9 pl-3 pr-2 flex items-center border-b border-neutral-200">
        <h2 className="font-semibold text-body text-neutral-900">Capas</h2>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar capas"
          className="ml-auto size-6 flex items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <X className="size-3.5" />
        </button>
      </header>
      <fieldset className="px-3 py-2 flex flex-col gap-0.5">
        <legend className="sr-only">Capas visibles</legend>
        {CAPAS.map(({ clave, etiqueta }) => (
          <label key={clave} className="flex min-h-7 items-center gap-2 text-body-sm font-sans text-neutral-900 cursor-pointer">
            <input type="checkbox" checked={capas[clave]} onChange={() => onCambiarCapa(clave)} className="accent-primary-600" />
            {etiqueta}
          </label>
        ))}
      </fieldset>
      <footer className="flex min-h-9 items-center border-t border-neutral-200 px-3 text-body-sm text-neutral-600">
        {ocultas === 0 ? (
          'Se ven todas las capas'
        ) : (
          <>
            {ocultas} {ocultas === 1 ? 'capa oculta' : 'capas ocultas'}
            <button type="button" onClick={onMostrarTodas} className="ml-auto font-medium text-primary-700 hover:underline">
              Mostrar todas
            </button>
          </>
        )}
      </footer>
    </section>
  );
};
