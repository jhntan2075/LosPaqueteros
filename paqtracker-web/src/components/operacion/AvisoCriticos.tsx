import React, { useEffect, useRef, useState } from 'react';
import type { AlertaOperacion } from '../../lib/atencion';
import { MarcaSemaforo } from '../map/simbolos';

// Aviso agrupado de críticos nuevos, sobre el mapa. No usa el aviso global: ese muestra uno a la vez y
// taparía el "Deshacer" de una avería recién registrada. No roba el foco.

const DURACION_MS = 10_000;

export const AvisoCriticos: React.FC<{ alertas: AlertaOperacion[]; onVer: () => void; onDescartar: () => void }> = ({
  alertas,
  onVer,
  onDescartar,
}) => {
  // Con el puntero o el foco encima no se va (WCAG 2.2.1).
  const [retenido, setRetenido] = useState(false);
  const descartar = useRef(onDescartar);
  useEffect(() => {
    descartar.current = onDescartar;
  });
  const clave = alertas.map((a) => a.id).join('|');
  // Al desaparecer (visto o descartado) no llega mouseleave ni blur: la retención se suelta aquí.
  if (retenido && !clave) setRetenido(false);
  useEffect(() => {
    if (!clave || retenido) return;
    const temporizador = setTimeout(() => descartar.current(), DURACION_MS);
    return () => clearTimeout(temporizador);
  }, [clave, retenido]);

  if (alertas.length === 0) return null;
  return (
    <div
      onMouseEnter={() => setRetenido(true)}
      onMouseLeave={() => setRetenido(false)}
      onFocus={() => setRetenido(true)}
      onBlur={() => setRetenido(false)}
      className="pointer-events-auto flex max-w-full items-center gap-2 rounded-card border border-critical-600/40 bg-superficie py-1 pl-3 pr-1 text-body-sm text-neutral-900 shadow-overlay"
    >
      <MarcaSemaforo nivel="ROJO" />
      <span role="status" className="min-w-0 truncate font-medium">
        {alertas.length === 1 ? `Crítico nuevo: ${alertas[0].titulo}` : `${alertas.length} críticos nuevos`}
      </span>
      <button type="button" onClick={onVer} className="min-h-6 rounded-control px-2 font-medium text-primary-700 hover:bg-primary-50">
        Ver
      </button>
      <button type="button" onClick={onDescartar} aria-label="Descartar aviso" className="size-6 rounded-control text-neutral-600 hover:bg-neutral-100">
        ✕
      </button>
    </div>
  );
};
