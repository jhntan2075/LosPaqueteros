import React from 'react';
import { PackageOpen } from 'lucide-react';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';

// Sin pedidos pendientes el mapa queda vacío y parece una falla: se dice qué pasa y qué hacer (Nielsen 1).
// Es un estado, no un evento: no se descarta y se va solo cuando entra un pedido.

export const AvisoSinPedidos: React.FC<{ onRegistrar?: () => void }> = ({ onRegistrar }) => {
  const { pedidos, flota, estadoEjecucion } = useDatosOperacion();
  if (estadoEjecucion !== 'EN_CURSO' || Object.values(pedidos).some((p) => p.estado !== 'Entregado')) return null;
  const todasDisponibles = flota.length > 0 && flota.every((u) => u.estado === 'DISPONIBLE');
  return (
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-card border border-neutral-200 bg-superficie py-2 pl-3 pr-2 text-body-sm shadow-overlay">
      <PackageOpen className="size-4 shrink-0 text-neutral-600" aria-hidden="true" />
      <div role="status">
        <p className="font-medium text-neutral-900">No hay pedidos pendientes</p>
        {todasDisponibles && <p className="text-neutral-600">Las {flota.length} unidades están disponibles en los almacenes.</p>}
      </div>
      {onRegistrar && (
        <button type="button" onClick={onRegistrar} className="min-h-7 rounded-control px-2 font-medium text-primary-700 hover:bg-primary-50">
          Registrar pedido
        </button>
      )}
    </div>
  );
};
