import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_ESTADO_FRACCION } from '../../config/glosario';
import { cn } from '../../lib/clases';
import { minutosEntre } from '../../lib/envios';
import { formatearDuracion, formatearHora } from '../../lib/formato';
import type { Coordenada } from '../../types/domain';
import type { EstadoFraccion, Fraccion } from '../../types/operacion';

// Fila de una fracción de pedido (la parte que lleva una unidad), compartida por el detalle del almacén
// (en camino / por salir / entregados), la lista de pedidos y el detalle del pedido.

/** Qué hora destaca la segunda línea: la salida (por salir), la llegada (en camino) o la entrega. */
export type ContextoFraccion = 'salida' | 'llegada' | 'entrega' | 'ruta';

const COLOR_ESTADO: Record<EstadoFraccion, string> = {
  PROGRAMADA: 'text-neutral-900',
  EN_CAMINO: 'text-primary-600',
  ENTREGADA: 'text-ok-700',
  LIBERADA: 'text-neutral-600',
};

const PUNTO_ESTADO: Record<EstadoFraccion, string> = {
  PROGRAMADA: 'border border-neutral-500 bg-superficie',
  EN_CAMINO: 'bg-primary-600',
  ENTREGADA: 'bg-ok-600',
  LIBERADA: 'border border-neutral-400 bg-neutral-200',
};

const nombreAlmacen = (id: Fraccion['origen']) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;

/** "en 35 min" / "hace 2 h 10 min" respecto del reloj simulado. */
const relativo = (fecha: Date, ahora: Date) => {
  const minutos = minutosEntre(ahora, fecha);
  return minutos >= 0 ? `en ${formatearDuracion(minutos)}` : `hace ${formatearDuracion(-minutos)}`;
};

function segundaLinea(f: Fraccion, contexto: ContextoFraccion, ahora: Date, destino?: Coordenada): string {
  const hacia = destino ? ` → (${destino.x},${destino.y})` : '';
  if (contexto === 'salida') return `sale ${formatearHora(f.salida)} · ${relativo(f.salida, ahora)}${hacia}`;
  if (contexto === 'llegada') return `llega ${formatearHora(f.llegada)} · ${relativo(f.llegada, ahora)}${hacia}`;
  if (contexto === 'entrega') return `entregada ${formatearHora(f.llegada)} · ${relativo(f.llegada, ahora)}${hacia}`;
  const llegada = f.estado === 'ENTREGADA' ? `entregada ${formatearHora(f.llegada)}` : `llega ${formatearHora(f.llegada)}`;
  return `${nombreAlmacen(f.origen)} → ${f.unidad} · sale ${formatearHora(f.salida)} · ${llegada}`;
}

interface FilaFraccionProps {
  fraccion: Fraccion;
  /** Fracciones del pedido: con una sola se muestra el código del pedido, sin numerar. */
  total: number;
  contexto: ContextoFraccion;
  ahora: Date;
  destino?: Coordenada;
  resaltada?: boolean;
  /** La segunda línea baja de renglón en vez de recortarse (panel angosto de Operación). */
  completa?: boolean;
  /** Sin valor, la fila es de solo lectura. */
  onElegir?: (fraccion: Fraccion) => void;
}

export const FilaFraccion: React.FC<FilaFraccionProps> = ({ fraccion: f, total, contexto, ahora, destino, resaltada = false, completa = false, onElegir }) => {
  const contenido = (
    <>
      <span className="col-start-1 row-start-1 flex items-center gap-1.5 min-w-0">
        <span aria-hidden="true" className={cn('size-2 rounded-full shrink-0', PUNTO_ESTADO[f.estado])} />
        <span className="tabular-nums font-semibold text-neutral-900">{total > 1 ? f.codigo : f.pedido}</span>
        <span className="tabular-nums text-neutral-600 truncate">
          · {f.cantidad} paq. · {f.unidad}
        </span>
        <span className={cn('ml-auto whitespace-nowrap font-medium', COLOR_ESTADO[f.estado])}>{NOMBRE_ESTADO_FRACCION[f.estado]}</span>
      </span>
      {onElegir && <ChevronRight className="col-start-2 row-start-1 row-span-2 size-4 shrink-0 self-center text-neutral-400" aria-hidden="true" />}
      <span className={cn('col-start-1 row-start-2 pl-3.5 text-body-sm text-neutral-600 tabular-nums', completa ? '' : 'truncate')}>
        {segundaLinea(f, contexto, ahora, destino)}
      </span>
    </>
  );
  const base = cn(
    'w-full py-1.5 -mx-1 px-1.5 rounded-control grid items-center gap-x-1.5 gap-y-0.5 text-left text-body-sm',
    onElegir ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-1',
  );
  return (
    <li data-fraccion={f.codigo} aria-current={resaltada ? 'true' : undefined} className="border-b border-neutral-100 last:border-b-0">
      {onElegir ? (
        <button
          type="button"
          onClick={() => onElegir(f)}
          className={cn(base, resaltada ? 'bg-primary-50 ring-1 ring-primary-600' : 'hover:bg-neutral-50 transition')}
        >
          {contenido}
        </button>
      ) : (
        <div className={base}>{contenido}</div>
      )}
    </li>
  );
};
