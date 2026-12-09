import React from 'react';
import { useAnuncio } from '../../hooks/useAnuncio';
import { useCierreAutomatico } from '../../hooks/useCierreAutomatico';
import type { AlertaOperacion } from '../../lib/atencion';
import { MarcaSemaforo } from '../map/simbolos';
import { Aviso, Boton } from '../ui';

// Aviso agrupado de pedidos urgentes (nivel rojo, "críticos" en el código) nuevos, sobre el mapa. No usa el aviso global: ese muestra uno a la vez y
// taparía el "Deshacer" de una avería recién registrada. No roba el foco.

const DURACION_MS = 10_000;

export const AvisoCriticos: React.FC<{ alertas: AlertaOperacion[]; onVer: () => void; onDescartar: () => void }> = ({
  alertas,
  onVer,
  onDescartar,
}) => {
  const clave = alertas.map((a) => a.id).join('|');
  // Con el puntero o el foco encima no se va (WCAG 2.2.1).
  const { retenido, soltar, propsRetener } = useCierreAutomatico({ duracionMs: clave ? DURACION_MS : null, alVencer: onDescartar, reinicio: clave });
  // Al desaparecer (visto o descartado) no llega mouseleave ni blur: la retención se suelta aquí.
  if (retenido && !clave) soltar();
  const texto = alertas.length === 0 ? null : alertas.length === 1 ? `Pedido urgente nuevo: ${alertas[0].titulo}` : `${alertas.length} pedidos urgentes nuevos`;
  useAnuncio('criticos', alertas.length === 0 ? null : alertas.length === 1 ? `Hay un pedido urgente más: ${alertas[0].titulo}` : `Hay ${alertas.length} pedidos urgentes más`);

  if (!texto) return null;
  return (
    <Aviso
      {...propsRetener}
      data-aviso="criticos"
      flotante
      tono="critical"
      // Una sola línea con un botón al lado: el texto se centra con él, no pegado arriba.
      className="items-center"
      marca={<MarcaSemaforo nivel="ROJO" />}
      accion={
        <Boton variante="secundario" tamano="sm" onClick={onVer}>
          Ver urgentes
        </Boton>
      }
      onCerrar={onDescartar}
      etiquetaCerrar="Cerrar aviso de pedidos urgentes"
      tituloCerrar="Cerrar"
    >
      <span className="block min-w-0 break-words font-medium">{texto}</span>
    </Aviso>
  );
};
