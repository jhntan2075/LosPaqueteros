import React, { useId, useState } from 'react';
import { ChevronDown, ListFilter } from 'lucide-react';
import { cn } from '../../lib/clases';

// Filtros bajo demanda en el panel de Operación: la lista queda arriba. Plegados siguen diciendo cuáles
// están activos, para que una lista filtrada no parezca incompleta.

interface FiltrosPlegablesProps {
  /** Nombre de cada filtro aplicado; vacío si no hay ninguno. */
  activos: string[];
  onQuitar: () => void;
  /** Control que se queda a la vista junto al botón (el orden). */
  junto: React.ReactNode;
  children: React.ReactNode;
}

export const FiltrosPlegables: React.FC<FiltrosPlegablesProps> = ({ activos, onQuitar, junto, children }) => {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const n = activos.length;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {junto}
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          aria-controls={id}
          aria-label={n === 0 ? 'Filtrar lista' : `Filtrar lista, ${n} ${n === 1 ? 'activo' : 'activos'}`}
          className={cn(
            'ml-auto flex h-7 items-center gap-1 rounded-control border px-2 text-body-sm',
            n > 0 ? 'border-primary-600 bg-primary-50 font-medium text-primary-700' : 'border-neutral-300 bg-superficie text-neutral-900 hover:bg-neutral-50',
          )}
        >
          <ListFilter className="size-3.5" aria-hidden="true" />
          Filtrar lista
          {n > 0 && <span className="tabular-nums">· {n}</span>}
          <ChevronDown className={cn('size-3.5', abierto && 'rotate-180')} aria-hidden="true" />
        </button>
      </div>
      {n > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 text-body-sm text-neutral-600">
          <span role="status" aria-label="Filtros activos">
            {activos.join(' · ')}
          </span>
          <button type="button" onClick={onQuitar} className="min-h-6 text-primary-700 hover:underline">
            Quitar filtros
          </button>
        </div>
      )}
      <div id={id} className={abierto ? 'flex flex-col gap-2' : 'hidden'}>
        {abierto && children}
      </div>
    </div>
  );
};
