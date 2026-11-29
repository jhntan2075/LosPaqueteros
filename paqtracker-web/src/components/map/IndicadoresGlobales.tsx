import React from 'react';
import { NOMBRE_CARGA } from '../../config/glosario';
import type { OcupacionGlobal } from '../../lib/operacion';
import { FONDO_SEMAFORO, TEXTO_SEMAFORO } from '../../lib/semaforo';
import { MarcaSemaforo } from './simbolos';

// Indicadores globales sobre el mapa (G01–G04): ocupación de la flota y de los almacenes en conjunto, con
// el semáforo + vacío en color y forma. Van en una sola tarjeta, aparte de las píldoras de acción, y cada
// uno abre su detalle. No dependen de los filtros del mapa: miden el conjunto.
//
// Tres formas con los mismos nombres accesibles: 'pildora' (sobre el mapa de Simulación), 'panel' (bloque
// Ocupación del estado de la operación, con barra) y 'franja' (panel de estado cerrado).

export type FormaIndicadores = 'pildora' | 'panel' | 'franja';

interface IndicadorProps {
  etiqueta: string;
  ocupacion: OcupacionGlobal;
  /** Qué mide, para el tooltip y el lector de pantalla. */
  descripcion: string;
  sinDatos: string;
  onAbrir?: () => void;
  forma: FormaIndicadores;
  /** Rótulo visible, si el espacio obliga a abreviar el nombre. */
  rotulo?: string;
}

const CLASE_FORMA: Record<FormaIndicadores, string> = {
  pildora: 'h-full px-3 flex items-center gap-2 whitespace-nowrap',
  panel: 'min-h-7 w-full px-1.5 rounded-control flex items-center gap-2 whitespace-nowrap',
  franja: 'min-h-6 w-full py-1 rounded-control flex flex-col items-center gap-0.5 whitespace-nowrap',
};

const Indicador: React.FC<IndicadorProps> = ({ etiqueta, ocupacion, descripcion, sinDatos, onAbrir, forma, rotulo = etiqueta }) => {
  const { nivel, fraccion } = ocupacion;
  const porcentaje = fraccion === null ? null : Math.round(fraccion * 100);
  const lectura =
    porcentaje === null || !nivel
      ? `${etiqueta}: ${sinDatos}`
      : `${etiqueta}: ${porcentaje} %, ${NOMBRE_CARGA[nivel].toLowerCase()} (${ocupacion.cantidad} de ${ocupacion.capacidad})`;
  const contenido = (
    <>
      <span className={`text-caption text-neutral-600 font-sans ${forma === 'panel' ? 'w-16 shrink-0 text-left' : ''}`}>{rotulo}</span>
      {forma === 'panel' && (
        <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-100">
          {porcentaje !== null && nivel && (
            <span className={`block h-full ${FONDO_SEMAFORO[nivel]}`} style={{ width: `${Math.min(100, porcentaje)}%` }} />
          )}
        </span>
      )}
      {porcentaje === null || !nivel ? (
        <span className="text-body-sm text-neutral-600">—</span>
      ) : (
        <span className="flex items-center gap-1">
          <MarcaSemaforo nivel={nivel} />
          <span className={`tabular-nums font-semibold whitespace-nowrap ${forma === 'franja' ? 'text-body-sm' : 'text-body'} ${TEXTO_SEMAFORO[nivel]}`}>
            {porcentaje} %
          </span>
        </span>
      )}
    </>
  );
  const clase = CLASE_FORMA[forma];
  return onAbrir ? (
    <button type="button" onClick={onAbrir} aria-label={`${lectura}. ${descripcion}. Ver detalle`} title={descripcion} className={`${clase} hover:bg-neutral-50 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600`}>
      {contenido}
    </button>
  ) : (
    <div role="group" aria-label={`${lectura}. ${descripcion}`} title={descripcion} className={clase}>
      {contenido}
    </div>
  );
};

interface IndicadoresGlobalesProps {
  flota: OcupacionGlobal;
  almacenes: OcupacionGlobal;
  onAbrirFlota?: () => void;
  onAbrirAlmacenes?: () => void;
  forma?: FormaIndicadores;
}

const CLASE_REGION: Record<FormaIndicadores, string> = {
  pildora: 'h-8 bg-superficie shadow-xs rounded-full border border-neutral-200 flex items-center overflow-hidden',
  panel: 'flex flex-col gap-0.5',
  franja: 'flex flex-col items-stretch gap-1 border-t border-neutral-200 pt-2',
};

export const IndicadoresGlobales: React.FC<IndicadoresGlobalesProps> = ({
  flota,
  almacenes,
  onAbrirFlota,
  onAbrirAlmacenes,
  forma = 'pildora',
}) => (
  <section aria-label="Ocupación global" className={CLASE_REGION[forma]}>
    <Indicador
      forma={forma}
      etiqueta="Flota"
      ocupacion={flota}
      descripcion="Paquetes a bordo sobre la capacidad de las unidades fuera del almacén"
      sinDatos="sin unidades fuera"
      onAbrir={onAbrirFlota}
    />
    {forma === 'pildora' && <span className="w-px h-4 bg-neutral-200" aria-hidden="true" />}
    <Indicador
      forma={forma}
      etiqueta="Almacenes"
      rotulo={forma === 'franja' ? 'Almac.' : undefined}
      ocupacion={almacenes}
      descripcion="Stock total de los almacenes intermedios sobre su capacidad total"
      sinDatos="sin datos de stock"
      onAbrir={onAbrirAlmacenes}
    />
  </section>
);
