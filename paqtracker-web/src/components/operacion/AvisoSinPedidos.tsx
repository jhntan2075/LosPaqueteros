import React from 'react';
import { PackageOpen } from 'lucide-react';
import { useAnuncio } from '../../hooks/useAnuncio';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDescartable } from '../../hooks/useDescartable';
import { Aviso, Boton } from '../ui';

// Sin pedidos pendientes el mapa queda vacío y parece una falla: se dice qué pasa y qué hacer (Nielsen 1).
// Es un estado, no un evento: se va solo cuando entra un pedido. Se puede cerrar con la ✕; vuelve a aparecer la
// próxima vez que la operación se quede sin pedidos.

export const AvisoSinPedidos: React.FC<{ onRegistrar?: () => void }> = ({ onRegistrar }) => {
  const { pedidos, flota, estadoEjecucion } = useDatosOperacion();
  const { visible, cerrar } = useDescartable(estadoEjecucion === 'EN_CURSO' && !Object.values(pedidos).some((p) => p.estado !== 'Entregado'));
  useAnuncio('sin-pedidos', visible ? 'Sin pedidos pendientes en la operación' : null);
  if (!visible) return null;
  const todasDisponibles = flota.length > 0 && flota.every((u) => u.estado === 'DISPONIBLE');
  return (
    <Aviso
      flotante
      tono="neutral"
      // Sin la segunda línea el título queda solo junto al botón: se centra con él.
      className={todasDisponibles ? undefined : 'items-center'}
      icono={PackageOpen}
      titulo="No hay pedidos pendientes"
      accion={
        onRegistrar && (
          <Boton variante="secundario" tamano="sm" onClick={onRegistrar}>
            Registrar pedido
          </Boton>
        )
      }
      onCerrar={cerrar}
      etiquetaCerrar="Cerrar aviso de pedidos"
    >
      {todasDisponibles && <p className="text-neutral-600">Las {flota.length} unidades están disponibles en los almacenes.</p>}
    </Aviso>
  );
};
