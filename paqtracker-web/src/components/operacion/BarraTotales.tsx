import React from 'react';
import { cn } from '../../lib/clases';
import { mismoFoco, type FocoOperacion } from '../../lib/focoOperacion';
import type { NivelCarga } from '../../lib/semaforo';
import { MarcaSemaforo } from '../map/simbolos';

// Reparto de un total: barra apilada y, debajo, una leyenda en la que cada fila es un botón. La barra solo
// informa; la fila abre la lista de lo que cuenta y lo resalta en el mapa.

export interface Segmento {
  etiqueta: string;
  valor: number;
  /** Clase de fondo del segmento y de su marca. */
  color: string;
  /** Marca con forma propia del semáforo; sin valor, un cuadrado del color del segmento. */
  marca?: NivelCarga;
  foco: FocoOperacion;
  titulo?: string;
}

interface BarraTotalesProps {
  segmentos: Segmento[];
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
}

export const BarraTotales: React.FC<BarraTotalesProps> = ({ segmentos, foco, onElegir }) => (
  <div className="flex flex-col gap-1.5">
    <div
      role="img"
      aria-label={segmentos.map((s) => `${s.etiqueta} ${s.valor}`).join(', ')}
      className="flex h-2 gap-px overflow-hidden rounded-full bg-neutral-100"
    >
      {segmentos.map((s) => s.valor > 0 && <span key={s.etiqueta} className={s.color} style={{ flexGrow: s.valor }} />)}
    </div>
    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 [@container_(max-width:270px)]:grid-cols-1">
      {segmentos.map((s) => {
        const elegido = mismoFoco(foco, s.foco);
        return (
          <button
            key={s.etiqueta}
            type="button"
            aria-pressed={elegido}
            aria-label={`${s.etiqueta}: ${s.valor}`}
            title={s.titulo ?? 'Ver la lista y resaltar en el mapa'}
            onClick={() => onElegir(s.foco)}
            className={cn(
              'flex min-h-6 min-w-0 items-center gap-1.5 rounded-control px-1.5 text-left text-body-sm outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
              elegido ? 'bg-primary-100 text-primary-700' : 'text-neutral-700 hover:bg-neutral-100',
            )}
          >
            {s.marca ? <MarcaSemaforo nivel={s.marca} /> : <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-sm', s.color)} />}
            <span className="min-w-0 truncate">{s.etiqueta}</span>
            <span className="ml-auto font-semibold tabular-nums">{s.valor}</span>
          </button>
        );
      })}
    </div>
  </div>
);
