import React from 'react';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import type { AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import { alertasOperacion, desgloseUrgentes } from '../../lib/atencion';
import type { FocoOperacion } from '../../lib/focoOperacion';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { ListaAtencion } from './ListaAtencion';
import { TotalesEstado } from './TotalesEstado';

// Pestaña "Estado" de Operación: primero cuánto (totales) y debajo qué atender.

interface PestanaEstadoProps {
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  onRegistrarAveria: AbrirRegistroAveria;
}

export const PestanaEstado: React.FC<PestanaEstadoProps> = ({ foco, onElegir, ...atencion }) => {
  const alertas = alertasOperacion(useDatosOperacion());
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      {alertas.some((a) => a.gravedad === 'critica') && (
        <p role="note" aria-label="Detalle de urgentes" className="border-b border-neutral-100 px-3 py-1 text-caption text-neutral-600">
          {desgloseUrgentes(alertas)}
        </p>
      )}
      <TotalesEstado foco={foco} onElegir={onElegir} />
      <ListaAtencion {...atencion} />
    </div>
  );
};
