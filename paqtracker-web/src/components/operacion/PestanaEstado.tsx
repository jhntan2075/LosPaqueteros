import React from 'react';
import type { AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import type { FocoOperacion } from '../../lib/focoOperacion';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { ListaAtencion } from './ListaAtencion';
import { TotalesEstado } from './TotalesEstado';

// Pestaña "Resumen" de Operación: primero qué atender (averías, stock bajo, pedidos críticos), después cuánto
// (totales) y al final lo informativo (bloqueos y avisos).

interface PestanaEstadoProps {
  foco: FocoOperacion | null;
  onElegir: (foco: FocoOperacion) => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  onRegistrarAveria: AbrirRegistroAveria;
}

export const PestanaEstado: React.FC<PestanaEstadoProps> = ({ foco, onElegir, ...atencion }) => (
  <div className="min-h-0 flex-1 overflow-y-auto">
    <ListaAtencion parte="urgente" {...atencion} />
    <TotalesEstado foco={foco} onElegir={onElegir} />
    <ListaAtencion parte="resto" {...atencion} />
  </div>
);
