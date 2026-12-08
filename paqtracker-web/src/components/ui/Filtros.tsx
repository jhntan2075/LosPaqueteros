import React from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check } from 'lucide-react';
import { cn } from '../../lib/clases';

// Controles de filtro y orden del panel lateral (docs/superpowers/specs/2026-12-07-barra-lateral-revision-design.md §9).
// Una sola altura (24 px) para chips, segmentados, selectores y botones de filtro, y un solo "seleccionado":
// azul 50, borde y texto azul (el mismo de las pestañas y los totales), con la marca ✓ en los chips.

/** Altura de todo control compacto del panel. En celular sube para el dedo (WCAG 2.5.8 pide 24 px como mínimo). */
export const ALTURA_CONTROL = 'h-6 max-sm:h-9';

const SELECCIONADO = 'border-primary-600 bg-primary-50 font-semibold text-primary-700';
const REPOSO = 'border-neutral-300 bg-superficie text-neutral-600 hover:border-neutral-300 hover:text-neutral-900';

interface ChipFiltroProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  seleccionado: boolean;
  /** Cantidad entre paréntesis. Con 0 no se muestra: cinco «(0)» seguidos solo hacen ruido. */
  conteo?: number;
}

/** Chip de filtro: un botón con `aria-pressed`. */
export const ChipFiltro = React.forwardRef<HTMLButtonElement, ChipFiltroProps>(
  ({ seleccionado, conteo, className, children, ...resto }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-pressed={seleccionado}
      className={cn(
        'inline-flex items-center gap-1 rounded-control border px-2 font-sans text-body-sm tabular-nums transition-colors',
        ALTURA_CONTROL,
        seleccionado ? SELECCIONADO : REPOSO,
        className,
      )}
      {...resto}
    >
      {seleccionado && <Check className="size-3 shrink-0" aria-hidden="true" />}
      {children}
      {conteo !== undefined && conteo > 0 && ` (${conteo})`}
    </button>
  ),
);
ChipFiltro.displayName = 'ChipFiltro';

/** Contenedor de opciones excluyentes unidas en un solo borde. */
export const GrupoSegmentado: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...resto }) => (
  <div role="group" className={cn('inline-flex overflow-hidden rounded-control border border-neutral-300 bg-superficie', className)} {...resto} />
);

interface OpcionSegmentadaProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  seleccionado: boolean;
}

export const OpcionSegmentada: React.FC<OpcionSegmentadaProps> = ({ seleccionado, className, ...resto }) => (
  <button
    type="button"
    aria-pressed={seleccionado}
    className={cn(
      'inline-flex items-center justify-center border-l border-neutral-300 px-2 font-sans text-body-sm first:border-l-0',
      ALTURA_CONTROL,
      seleccionado ? 'bg-primary-50 font-semibold text-primary-700' : 'bg-superficie text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900',
      className,
    )}
    {...resto}
  />
);

/** Clases del `<select>` compacto (mismo alto que los chips). */
export const CLASE_SELECTOR_COMPACTO =
  'h-6 max-sm:h-9 rounded-control border border-neutral-300 bg-superficie px-1.5 text-body-sm text-neutral-900 focus:border-primary-600 focus:outline-none';

/** Botón de solo ícono o con texto, del mismo alto que un chip: «Filtrar lista», «Pausar», sentido del orden. */
export const CLASE_BOTON_COMPACTO =
  'h-6 max-sm:h-9 inline-flex items-center justify-center gap-1 rounded-control border border-neutral-300 bg-superficie px-2 font-sans text-body-sm text-neutral-900 hover:bg-neutral-50';

/** Campo de búsqueda de las listas del panel: algo más alto que un chip porque se escribe en él. */
export const CLASE_BUSCADOR =
  'h-7 max-sm:h-10 w-full rounded-control border border-neutral-300 bg-superficie px-2.5 pr-7 text-body-sm text-neutral-900 placeholder-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600';

interface OrdenarPorProps<T extends string> {
  id: string;
  valor: T;
  opciones: { valor: T; etiqueta: string }[];
  onCambiar: (valor: T) => void;
  descendente: boolean;
  onAlternarSentido: () => void;
}

/** «Ordenar» + criterio + sentido: el mismo control en Pedidos y en Flota. */
export function OrdenarPor<T extends string>({ id, valor, opciones, onCambiar, descendente, onAlternarSentido }: OrdenarPorProps<T>) {
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor={id} className="font-sans text-body-sm whitespace-nowrap text-neutral-600">
        Ordenar
      </label>
      <select id={id} aria-label="Ordenar por" value={valor} onChange={(e) => onCambiar(e.target.value as T)} className={CLASE_SELECTOR_COMPACTO}>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={onAlternarSentido}
        aria-label={descendente ? 'Orden descendente; cambiar a ascendente' : 'Orden ascendente; cambiar a descendente'}
        title={descendente ? 'Mayor a menor (cambiar)' : 'Menor a mayor (cambiar)'}
        className={cn(CLASE_BOTON_COMPACTO, 'w-6 max-sm:w-9 px-0 text-neutral-700')}
      >
        {descendente ? <ArrowDownWideNarrow className="size-3.5" aria-hidden="true" /> : <ArrowUpNarrowWide className="size-3.5" aria-hidden="true" />}
      </button>
    </div>
  );
}

interface BarraAvanceProps {
  /** 0–1. */
  fraccion: number;
  /** Clase de fondo del relleno (semáforo, stock o azul). */
  relleno: string;
  className?: string;
  /** Si se da, la barra es un `meter` con ese nombre; sin él es decorativa (la cifra ya dice el valor). */
  etiqueta?: string;
}

/** Barra de avance del panel: siempre de 4 px, sin borde, con la pista en neutral 200. */
export const BarraAvance: React.FC<BarraAvanceProps> = ({ fraccion, relleno, className, etiqueta }) => {
  const acotada = Math.max(0, Math.min(1, fraccion));
  const accesible = etiqueta
    ? { role: 'meter', 'aria-label': etiqueta, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(acotada * 100) }
    : { 'aria-hidden': true as const };
  return (
    <div className={cn('h-1 w-full overflow-hidden rounded-full bg-neutral-200', className)} {...accesible}>
      <div className={cn('h-full rounded-full', relleno)} style={{ width: `${acotada * 100}%` }} />
    </div>
  );
};
