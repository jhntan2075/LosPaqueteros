import React from 'react';
import { AlertTriangle, BarChart3, ChevronLeft } from 'lucide-react';
import { CONSULTA_BARRA_ANGOSTA, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useRegistroAveria } from '../../hooks/useRegistroAveria';
import { conteoAtencion } from '../../lib/atencion';
import { cn } from '../../lib/clases';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { TituloGrupo } from '../ui';
import { ListaAtencion } from './ListaAtencion';
import { PulsoOperacion } from './PulsoOperacion';
import { RecursosOperacion } from './RecursosOperacion';

interface PanelEstadoProps {
  abierto: boolean;
  onAlternar: () => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  className?: string;
}

const claseBoton = 'relative size-8 rounded-control flex items-center justify-center text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900';

/**
 * Panel izquierdo "Estado de la operación": recursos (flota, almacenes, red vial) y lo que requiere atención.
 * Cerrado queda una franja con el contador de críticos; con la barra superior angosta el resumen del día entra en el panel.
 */
export const PanelEstado: React.FC<PanelEstadoProps> = ({ abierto, onAlternar, onSeleccionar, onCentrar, className }) => {
  const datos = useDatosOperacion();
  // Con la barra superior angosta el pulso no cabe allí y entra en este panel.
  const pulsoEnPanel = useConsultaMedios(CONSULTA_BARRA_ANGOSTA);
  const registro = useRegistroAveria((unidad) => onSeleccionar({ tipo: 'vehiculo', codigo: unidad }));
  const criticas = conteoAtencion(datos);
  // Solo cuenta las críticas (averías y pedidos en rojo); la lista de abajo trae además los avisos.
  const textoCriticas = `${criticas} ${criticas === 1 ? 'crítica' : 'críticas'}`;

  if (!abierto) {
    return (
      <div
        className={cn(
          'w-11 shrink-0 bg-superficie border border-neutral-200 rounded-card shadow-xs flex flex-col items-center py-2 gap-1.5',
          // En celular la franja se tumba bajo el mapa: ancho completo y una sola fila.
          'max-sm:w-full max-sm:h-11 max-sm:flex-row max-sm:justify-start max-sm:px-2 max-sm:py-0',
          className,
        )}
      >
        <button type="button" onClick={onAlternar} aria-label={`Abrir estado de la operación, ${textoCriticas}`} className={claseBoton}>
          <AlertTriangle aria-hidden="true" className="size-[18px]" />
          {criticas > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-critical-600 text-sobre-color text-caption font-semibold tabular-nums flex items-center justify-center"
            >
              {criticas > 99 ? '99+' : criticas}
            </span>
          )}
        </button>
        <button type="button" onClick={onAlternar} aria-label="Abrir recursos" className={claseBoton}>
          <BarChart3 aria-hidden="true" className="size-[18px]" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Estado de la operación"
      className={cn('flex-1 min-w-[264px] max-w-[440px] h-full bg-superficie border border-neutral-200 rounded-card shadow-xs flex flex-col overflow-hidden', className)}
    >
      <header className="h-11 shrink-0 px-3 flex items-center justify-between border-b border-neutral-200">
        <h2 className="font-sans text-title-sm text-neutral-900">Estado de la operación</h2>
        <button type="button" onClick={onAlternar} aria-label="Cerrar estado de la operación" className={claseBoton}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {pulsoEnPanel && (
          <div className="px-3 py-2.5 border-b border-neutral-200">
            <PulsoOperacion variante="panel" onSeleccionar={onSeleccionar} />
          </div>
        )}
        <RecursosOperacion onSeleccionar={onSeleccionar} />
        <TituloGrupo nivel={3} derecha={<span title={textoCriticas}>{criticas}</span>} className="px-3 pt-2.5">
          Requiere atención
        </TituloGrupo>
        <ListaAtencion onSeleccionar={onSeleccionar} onCentrar={onCentrar} onRegistrarAveria={registro.abrir} />
      </div>
      {registro.dialogo}
    </aside>
  );
};
