import React from 'react';
import { cn } from '../../lib/clases';
import { PUNTO_TONO } from '../ui';
import type { BarraDeRangos } from '../simulacion/textoRangos';

// Un semáforo dibujado como barra de 0 a 100 %: cada tramo con su color y, debajo, el texto completo de los
// rangos. La barra es decorativa (el color nunca es la única señal); el texto es lo que se lee y se anuncia.

const pct = (fraccion: number) => `${Math.round(fraccion * 100)} %`;

export const BarraRangos: React.FC<{ barra: BarraDeRangos }> = ({ barra }) => (
  <div data-barra-rangos className="flex flex-col gap-1.5 py-2.5">
    <span className="text-body-sm font-medium text-neutral-900">{barra.etiqueta}</span>
    <div aria-hidden="true" className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
      {barra.tramos.map((tramo) => (
        <span
          key={tramo.nombre}
          title={`${tramo.nombre}: ${pct(tramo.desde)}–${pct(tramo.hasta)}`}
          className={cn('h-full first:rounded-l-full last:rounded-r-full', tramo.tono === 'neutral' ? 'bg-neutral-300' : PUNTO_TONO[tramo.tono])}
          style={{ width: `${(tramo.hasta - tramo.desde) * 100}%` }}
        />
      ))}
    </div>
    <span className="text-caption tabular-nums text-neutral-600 text-pretty">{barra.texto}</span>
  </div>
);
