import React, { useState } from 'react';
import { nombreAveria } from '../../config/glosario';
import { admisionDeAverias } from '../../hooks/useAverias';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useRegistroBloqueo } from '../../hooks/useRegistroBloqueo';
import type { AbrirRegistroAveria } from '../../hooks/useRegistroAveria';
import { admisionDeBloqueos } from '../../lib/bloqueos';
import { formatearMomento } from '../../lib/formato';
import { cantidadBloqueos, nombreUnidad, pedidosEnRiesgo } from '../../lib/operacion';
import type { Coordenada } from '../../types/domain';
import type { SeleccionPanel } from '../../types/operacion';
import { FilaConBarra, TituloSeccion } from './comunes';

// --- Incidencias ---------------------------------------------------------------------------------

/** Filas de "Pedidos en riesgo" que se muestran antes de ofrecer "ver más": con 26 en riesgo no tenía sentido listarlos todos de una. */
const LIMITE_RIESGO_VISIBLE = 8;

export const ListaIncidencias: React.FC<{
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  onRegistrarAveria: AbrirRegistroAveria;
}> = ({ onSeleccionar, onCentrar, onRegistrarAveria }) => {
  const datos = useDatosOperacion();
  const riesgo = pedidosEnRiesgo(datos);
  const averiadas = datos.flota.filter((u) => u.estado === 'AVERIADA');
  const admision = admisionDeAverias(datos);
  const bloqueos = datos.bloqueos;
  const [verTodoElRiesgo, setVerTodoElRiesgo] = useState(false);
  const admisionBloqueos = admisionDeBloqueos(datos);
  const registroBloqueo = useRegistroBloqueo();
  const riesgoVisible = verTodoElRiesgo ? riesgo : riesgo.slice(0, LIMITE_RIESGO_VISIBLE);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <section className="px-3 pt-2.5 pb-2 flex flex-col gap-1 border-b border-neutral-200">
        <TituloSeccion derecha={riesgo.length}>Pedidos en riesgo · menos tiempo restante</TituloSeccion>
        {riesgoVisible.map((p) => (
          <FilaConBarra
            key={p.codigo}
            color={p.nivel === 'ROJO' ? 'rojo' : 'ambar'}
            titulo={`${p.codigo} · ${p.unidad}`}
            detalle={`quedan ${p.holgura} · llega ${p.eta}`}
            detalleMono
            onClick={() => onSeleccionar({ tipo: 'pedido', codigo: p.codigo })}
            className="py-1.5 rounded"
          />
        ))}
        {riesgo.length > LIMITE_RIESGO_VISIBLE && (
          <button
            type="button"
            onClick={() => setVerTodoElRiesgo(!verTodoElRiesgo)}
            className="self-start font-sans text-body-sm font-medium text-primary-600 hover:underline"
          >
            {verTodoElRiesgo ? 'Ver menos' : `Ver los ${riesgo.length - LIMITE_RIESGO_VISIBLE} restantes`}
          </button>
        )}
      </section>
      <section className="px-3 pt-2.5 pb-2 flex flex-col gap-1 border-b border-neutral-200">
        <TituloSeccion
          derecha={
            <span className="flex items-center gap-2.5">
              {averiadas.length}
              {admision.admite && (
                <button type="button" onClick={() => onRegistrarAveria()} className="font-sans font-medium text-critical-600 hover:underline">
                  + Registrar avería
                </button>
              )}
            </span>
          }
        >
          Averías activas
        </TituloSeccion>
        {!admision.admite && <p className="text-body-sm text-neutral-600">{admision.motivo}</p>}
        {averiadas.length === 0 && <p className="text-body-sm text-neutral-600">Ninguna unidad averiada.</p>}
        {averiadas.map((u) => (
          <FilaConBarra
            key={u.codigo}
            color="rojo"
            titulo={nombreUnidad(u)}
            detalle={`${
              u.averia ? `${nombreAveria(u.averia.tipo)} · vuelve ${formatearMomento(u.averia.vuelve, datos.reloj)}` : 'Fuera de servicio'
            } · (${Math.round(u.posicion.x)},${Math.round(u.posicion.y)})`}
            onClick={() => onSeleccionar({ tipo: 'vehiculo', codigo: u.codigo })}
            className="py-1.5 rounded"
          />
        ))}
      </section>
      <section className="px-3 pt-2.5 pb-2 flex flex-col gap-1">
        <TituloSeccion
          derecha={
            <span className="flex items-center gap-2.5">
              {cantidadBloqueos(datos)}
              {admisionBloqueos.admite && (
                <button type="button" onClick={registroBloqueo.abrir} className="font-sans font-medium text-critical-600 hover:underline">
                  + Registrar bloqueo
                </button>
              )}
            </span>
          }
        >
          Bloqueos activos
        </TituloSeccion>
        {bloqueos.map((b) => (
          <FilaConBarra
            key={b.id}
            color="rojo"
            titulo={`(${b.desde.x},${b.desde.y})–(${b.hasta.x},${b.hasta.y})`}
            detalle={`hasta ${b.fin}${b.rutasAfectadas > 0 ? ` · ${b.rutasAfectadas} ruta${b.rutasAfectadas > 1 ? 's' : ''} afectada${b.rutasAfectadas > 1 ? 's' : ''}` : ''}`}
            onClick={() => onCentrar({ x: (b.desde.x + b.hasta.x) / 2, y: (b.desde.y + b.hasta.y) / 2 })}
            className="py-1.5 rounded"
          />
        ))}
      </section>
      {registroBloqueo.dialogo}
    </div>
  );
};
