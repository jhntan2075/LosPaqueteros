import React from 'react';
import { NOMBRE_CARGA, NOMBRE_STOCK } from '../../config/glosario';
import type { OcupacionGlobal } from '../../lib/operacion';
import { TEXTO_SEMAFORO, TEXTO_STOCK } from '../../lib/semaforo';
import { MarcaSemaforo } from './simbolos';

// Indicadores globales sobre el mapa de Simulación (G01–G04): ocupación de la flota y de los almacenes en
// conjunto, con el semáforo + vacío en color y forma. Van en una sola tarjeta, aparte de las píldoras de acción,
// y cada uno abre su detalle. No dependen de los filtros del mapa. En Operación estos datos van en su barra.

interface IndicadorProps {
  etiqueta: string;
  ocupacion: OcupacionGlobal;
  /** Qué mide, para el tooltip y el lector de pantalla. */
  descripcion: string;
  sinDatos: string;
  onAbrir?: () => void;
  /** Mide stock: usa sus colores y nombres. */
  stock?: boolean;
}

const CLASE = 'h-full px-3 flex items-center gap-2 whitespace-nowrap';

const Indicador: React.FC<IndicadorProps> = ({ etiqueta, ocupacion, descripcion, sinDatos, onAbrir, stock = false }) => {
  const { nivel, fraccion } = ocupacion;
  // El stock de almacenes se lee al revés que la carga de la flota (verde = abastecido).
  const nombres = stock ? NOMBRE_STOCK : NOMBRE_CARGA;
  const texto = stock ? TEXTO_STOCK : TEXTO_SEMAFORO;
  const porcentaje = fraccion === null ? null : Math.round(fraccion * 100);
  const lectura =
    porcentaje === null || !nivel
      ? `${etiqueta}: ${sinDatos}`
      : `${etiqueta}: ${porcentaje} %, ${nombres[nivel].toLowerCase()} (${ocupacion.cantidad} de ${ocupacion.capacidad})`;
  const contenido = (
    <>
      <span className="text-caption text-neutral-600 font-sans">{etiqueta}</span>
      {porcentaje === null || !nivel ? (
        <span className="text-body-sm text-neutral-600">—</span>
      ) : (
        <span className="flex items-center gap-1">
          <MarcaSemaforo nivel={nivel} stock={stock} />
          <span className={`tabular-nums font-semibold whitespace-nowrap text-body ${texto[nivel]}`}>{porcentaje} %</span>
        </span>
      )}
    </>
  );
  return onAbrir ? (
    <button type="button" onClick={onAbrir} aria-label={`${lectura}. ${descripcion}. Ver detalle`} title={descripcion} className={`${CLASE} hover:bg-neutral-50 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600`}>
      {contenido}
    </button>
  ) : (
    <div role="group" aria-label={`${lectura}. ${descripcion}`} title={descripcion} className={CLASE}>
      {contenido}
    </div>
  );
};

interface IndicadoresGlobalesProps {
  flota: OcupacionGlobal;
  almacenes: OcupacionGlobal;
  onAbrirFlota?: () => void;
  onAbrirAlmacenes?: () => void;
}

export const IndicadoresGlobales: React.FC<IndicadoresGlobalesProps> = ({ flota, almacenes, onAbrirFlota, onAbrirAlmacenes }) => (
  <section aria-label="Ocupación global" className="h-8 bg-superficie shadow-xs rounded-full border border-neutral-200 flex items-center overflow-hidden">
    <Indicador
      etiqueta="Flota"
      ocupacion={flota}
      descripcion="Paquetes a bordo sobre la capacidad de las unidades fuera del almacén"
      sinDatos="sin unidades fuera"
      onAbrir={onAbrirFlota}
    />
    <span className="w-px h-4 bg-neutral-200" aria-hidden="true" />
    <Indicador
      etiqueta="Almacenes"
      stock
      ocupacion={almacenes}
      descripcion="Stock total de los almacenes intermedios sobre su capacidad total"
      sinDatos="sin datos de stock"
      onAbrir={onAbrirAlmacenes}
    />
  </section>
);
