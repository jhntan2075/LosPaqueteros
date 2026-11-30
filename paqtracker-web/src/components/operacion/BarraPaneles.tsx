import React from 'react';
import { AlertTriangle, BarChart3, Package, ScrollText, Truck, Warehouse } from 'lucide-react';
import { useFlechasPestanas } from '../../hooks/useFlechasPestanas';
import { cn } from '../../lib/clases';
import type { PestanaPanel } from '../../types/operacion';

const PESTANAS: { tipo: PestanaPanel; etiqueta: string; Icono: React.ComponentType<{ className?: string }> }[] = [
  { tipo: 'resumen', etiqueta: 'Resumen', Icono: BarChart3 },
  { tipo: 'incidencias', etiqueta: 'Incidencias', Icono: AlertTriangle },
  { tipo: 'pedidos', etiqueta: 'Pedidos', Icono: Package },
  { tipo: 'flota', etiqueta: 'Flota', Icono: Truck },
  { tipo: 'almacenes', etiqueta: 'Almacenes', Icono: Warehouse },
  { tipo: 'bitacora', etiqueta: 'Eventos', Icono: ScrollText },
];

interface BarraPanelesProps {
  /** Pestaña lógicamente activa; null cuando el panel está cerrado (no se resalta ninguna). */
  activa: PestanaPanel | null;
  onSeleccionar: (tipo: PestanaPanel) => void;
  /** Contador de alerta por pestaña; 0 o ausente no muestra insignia. */
  conteos?: Partial<Record<PestanaPanel, number>>;
  /** Pestañas que se muestran, en este orden; por defecto las seis. */
  pestanas?: PestanaPanel[];
  /** Cómo se dispone la barra: vertical a la derecha del mapa u horizontal bajo él. */
  orientacion?: 'vertical' | 'horizontal';
  className?: string;
}

/** Barra de pestañas del mapa de Simulación; Operación usa BarraInstrumentos. */
export const BarraPaneles: React.FC<BarraPanelesProps> = ({
  activa,
  onSeleccionar,
  conteos = {},
  pestanas,
  orientacion = 'vertical',
  className,
}) => {
  const visibles = pestanas ? pestanas.flatMap((t) => PESTANAS.filter((p) => p.tipo === t)) : PESTANAS;
  const teclado = useFlechasPestanas(
    visibles.map((p) => p.tipo),
    activa,
    onSeleccionar,
  );

  return (
    <nav
      aria-label="Paneles del mapa"
      role="tablist"
      aria-orientation={orientacion}
      className={cn('bg-superficie border-neutral-200 flex items-stretch shrink-0 w-16 flex-col border-l', className)}
    >
      {visibles.map(({ tipo, etiqueta, Icono }, indice) => {
        const esActiva = activa === tipo;
        const conteo = conteos[tipo];
        return (
          <button
            key={tipo}
            {...teclado(indice)}
            type="button"
            role="tab"
            data-pestana={tipo}
            aria-selected={esActiva}
            onClick={() => onSeleccionar(tipo)}
            title={etiqueta}
            aria-label={conteo && conteo > 0 ? `${etiqueta}, ${conteo} ${conteo === 1 ? 'pendiente' : 'pendientes'}` : undefined}
            className={cn(
              'relative h-12 flex flex-col items-center justify-center gap-0.5 transition outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600',
              'border-l-2',
              esActiva ? 'border-primary-600 bg-primary-50 text-primary-600' : 'border-transparent text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900',
            )}
          >
            <Icono className="size-4" />
            <span className="font-sans text-caption leading-none">{etiqueta}</span>
            {conteo !== undefined && conteo > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 right-1 min-w-4 h-4 px-1 rounded-full bg-critical-600 text-sobre-color text-caption font-semibold tabular-nums flex items-center justify-center"
              >
                {conteo > 99 ? '99+' : conteo}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
