import React, { useRef } from 'react';
import { AlertTriangle, BarChart3, Package, PanelRightClose, ScrollText, Truck, Warehouse } from 'lucide-react';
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
  /** Cómo se dispone la barra: vertical a la derecha del mapa; horizontal cuando se apila bajo él (celular). */
  orientacion?: 'vertical' | 'horizontal';
  /**
   * Franja de pestañas en la parte superior del panel abierto: en fila, icono sobre etiqueta, con la pestaña
   * activa subrayada. Es horizontal y reemplaza a `orientacion`.
   */
  integrada?: boolean;
  /** Con la barra integrada: botón para ocultar el panel de trabajo. */
  onOcultar?: () => void;
  className?: string;
}

/**
 * Barra de pestañas del mapa. Cerrado el panel es una barra vertical pegada al borde derecho, siempre visible:
 * abre o cambia la pestaña del panel lateral. Con el panel abierto va integrada en su parte superior.
 */
export const BarraPaneles: React.FC<BarraPanelesProps> = ({
  activa,
  onSeleccionar,
  conteos = {},
  pestanas,
  orientacion = 'vertical',
  integrada = false,
  onOcultar,
  className,
}) => {
  const visibles = pestanas ? pestanas.flatMap((t) => PESTANAS.filter((p) => p.tipo === t)) : PESTANAS;
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  // Patrón de pestañas (WAI-ARIA): Tab entra en una sola; las flechas, Inicio y Fin recorren el resto.
  const indiceActivo = visibles.findIndex((p) => p.tipo === activa);
  const alPulsarTecla = (e: React.KeyboardEvent, indice: number) => {
    const destino: Record<string, number> = {
      ArrowRight: indice + 1,
      ArrowDown: indice + 1,
      ArrowLeft: indice - 1,
      ArrowUp: indice - 1,
      Home: 0,
      End: visibles.length - 1,
    };
    if (!(e.key in destino)) return;
    e.preventDefault();
    e.stopPropagation();
    const siguiente = (destino[e.key] + visibles.length) % visibles.length;
    botones.current[siguiente]?.focus();
    // Con el panel cerrado solo se mueve el foco: abrirlo es una decisión (Enter o Espacio).
    if (activa !== null) onSeleccionar(visibles[siguiente].tipo);
  };

  const lista = (
    <nav
      aria-label="Paneles del mapa"
      role="tablist"
      aria-orientation={integrada ? 'horizontal' : orientacion}
      className={cn(
        'bg-superficie border-neutral-200 flex items-stretch',
        integrada ? 'min-w-0 flex-1 flex-row' : 'shrink-0 w-16 flex-col border-l',
        !integrada && className,
      )}
    >
      {visibles.map(({ tipo, etiqueta, Icono }, indice) => {
        const esActiva = activa === tipo;
        const conteo = conteos[tipo];
        return (
          <button
            key={tipo}
            ref={(el) => {
              botones.current[indice] = el;
            }}
            type="button"
            role="tab"
            data-pestana={tipo}
            aria-selected={esActiva}
            tabIndex={indice === Math.max(0, indiceActivo) ? 0 : -1}
            onClick={() => onSeleccionar(tipo)}
            onKeyDown={(e) => alPulsarTecla(e, indice)}
            title={etiqueta}
            aria-label={conteo && conteo > 0 ? `${etiqueta}, ${conteo} ${conteo === 1 ? 'pendiente' : 'pendientes'}` : undefined}
            className={cn(
              'relative h-14 flex flex-col items-center justify-center gap-1 transition outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600',
              integrada ? 'flex-1 min-w-6 border-b-2' : 'border-l-2',
              // Angosto, la activa necesita más ancho para su rótulo.
              integrada && esActiva && '[@container_(max-width:329px)]:flex-[2]',
              esActiva ? 'border-primary-600 bg-primary-50 text-primary-600' : 'border-transparent text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900',
            )}
          >
            <Icono className="size-[18px]" />
            <span className={cn('font-sans text-caption leading-none', integrada && !esActiva && '[@container_(max-width:329px)]:sr-only')}>
              {etiqueta}
            </span>
            {conteo !== undefined && conteo > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1 min-w-4 h-4 px-1 rounded-full bg-critical-600 text-sobre-color text-caption font-semibold tabular-nums flex items-center justify-center"
              >
                {conteo > 99 ? '99+' : conteo}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
  if (!integrada) return lista;
  return (
    <div className={cn('flex w-full shrink-0 items-stretch border-b border-neutral-200 bg-superficie [container-type:inline-size]', className)}>
      {lista}
      {onOcultar && (
        <button
          type="button"
          onClick={onOcultar}
          aria-label="Ocultar panel de trabajo"
          title="Ocultar ( ] )"
          className="flex min-w-7 items-center justify-center text-neutral-600 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
        >
          <PanelRightClose className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
