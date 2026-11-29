import React from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { cn } from '../../lib/clases';
import type { FocoOperacion } from '../../lib/focoOperacion';
import { formatearAntiguedad } from '../../lib/formato';
import { conteoHolgura } from '../../lib/indicadoresOperacion';
import { ocupacionAlmacenes, ocupacionFlota } from '../../lib/operacion';
import { IndicadoresGlobales } from '../map/IndicadoresGlobales';
import { MarcaSemaforo } from '../map/simbolos';
import { IndicadoresOperacion } from './IndicadoresOperacion';

// Columna izquierda de Operación ("cuánto"). Cerrada deja una franja con lo esencial: los críticos y la
// ocupación global (G01–G04), visibles sin abrir nada.

interface PanelEstadoProps {
  abierto: boolean;
  onAlternar: () => void;
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
  /** Región "Ocupación global": cada indicador abre su lista. */
  onAbrirFlota: () => void;
  onAbrirAlmacenes: () => void;
  segundosDesdeActualizacion?: number;
  className?: string;
}

export const PanelEstado: React.FC<PanelEstadoProps> = ({
  abierto,
  onAlternar,
  foco,
  onElegir,
  onAbrirFlota,
  onAbrirAlmacenes,
  segundosDesdeActualizacion,
  className,
}) => {
  const datos = useDatosOperacion();
  const { rojo } = conteoHolgura(datos);

  if (!abierto) {
    return (
      <div className={cn('flex h-full w-full flex-col items-stretch gap-2 overflow-y-auto border-r border-neutral-200 bg-superficie p-1', className)}>
        <button
          type="button"
          onClick={onAlternar}
          aria-label={`Abrir estado de la operación, ${rojo} ${rojo === 1 ? 'pedido crítico' : 'pedidos críticos'}`}
          title="Mostrar el estado ( [ )"
          className="flex flex-col items-center gap-1 rounded-control py-1.5 text-neutral-700 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          <PanelLeftOpen className="size-4" aria-hidden="true" />
          <span className="text-center text-caption leading-tight text-neutral-600">Pedidos críticos</span>
          <span className="flex items-center gap-1 text-title-sm tabular-nums">
            {rojo > 0 && <MarcaSemaforo nivel="ROJO" />}
            {rojo}
          </span>
        </button>
        <IndicadoresGlobales
          forma="franja"
          flota={ocupacionFlota(datos.flota)}
          almacenes={ocupacionAlmacenes(datos.almacenes)}
          onAbrirFlota={onAbrirFlota}
          onAbrirAlmacenes={onAbrirAlmacenes}
        />
      </div>
    );
  }

  return (
    <aside aria-label="Estado de la operación" className={cn('flex h-full min-h-0 w-full flex-col border-r border-neutral-200 bg-superficie', className)}>
      <header className="flex items-start gap-2 border-b border-neutral-200 px-3 py-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-title-sm text-neutral-900">Estado de la operación</h2>
          {segundosDesdeActualizacion !== undefined && (
            <p className="text-caption tabular-nums text-neutral-600">actualizado hace {formatearAntiguedad(segundosDesdeActualizacion)}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onAlternar}
          aria-label="Ocultar estado de la operación"
          title="Ocultar ( [ )"
          className="flex size-7 shrink-0 items-center justify-center rounded-control text-neutral-600 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          <PanelLeftClose className="size-4" aria-hidden="true" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [container-type:inline-size]">
        <IndicadoresOperacion foco={foco} onElegir={onElegir} onAbrirFlota={onAbrirFlota} onAbrirAlmacenes={onAbrirAlmacenes} />
      </div>
    </aside>
  );
};
