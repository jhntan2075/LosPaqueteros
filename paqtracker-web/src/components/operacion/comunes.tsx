import React from 'react';
import { TituloGrupo } from '../ui';

// Piezas compartidas por los paneles de Operación (flota, bitácora, incidencias, detalles).

export const TituloSeccion: React.FC<{ children: React.ReactNode; derecha?: React.ReactNode }> = ({ children, derecha }) => (
  <TituloGrupo nivel={2} derecha={derecha} className="gap-3">
    {children}
  </TituloGrupo>
);

const COLOR_BARRA = {
  rojo: 'bg-critical-600',
  ambar: 'bg-warn-500',
  azul: 'bg-primary-600',
  gris: 'bg-neutral-400',
} as const;

/** Fila con barra de color a la izquierda: usada por "Requiere atención", bitácora e incidencias. */
export const FilaConBarra: React.FC<{
  color: keyof typeof COLOR_BARRA;
  titulo: string;
  detalle: React.ReactNode;
  detalleMono?: boolean;
  derecha?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}> = ({ color, titulo, detalle, detalleMono = false, derecha, onClick, className = '' }) => {
  const contenido = (
    <>
      <span className={`w-1 self-stretch rounded-full shrink-0 ${COLOR_BARRA[color]}`} />
      <span className="flex-1 min-w-0 flex flex-col gap-0.5 text-left">
        <span className="font-sans font-semibold text-body-sm text-neutral-900 truncate">{titulo}</span>
        <span className={`text-body-sm text-neutral-600 truncate ${detalleMono ? 'tabular-nums' : 'font-sans'}`}>{detalle}</span>
      </span>
      {derecha}
    </>
  );
  const clases = `flex items-stretch gap-2.5 ${className}`;
  return onClick ? (
    <button type="button" onClick={onClick} className={`${clases} w-full hover:bg-neutral-50 transition`}>
      {contenido}
    </button>
  ) : (
    <div className={clases}>{contenido}</div>
  );
};

export const Subpestanas = <T extends string>({
  opciones,
  activa,
  onCambiar,
  etiqueta,
  derecha,
}: {
  opciones: { valor: T; etiqueta: string }[];
  activa: T;
  onCambiar: (valor: T) => void;
  etiqueta: string;
  derecha?: React.ReactNode;
}) => (
  <div className="px-3 flex items-center gap-3 border-b border-neutral-200 bg-superficie shrink-0">
    <div className="flex flex-1 min-w-0 items-center gap-3.5 overflow-x-auto text-body-sm" role="tablist" aria-label={etiqueta}>
      {opciones.map(({ valor, etiqueta: texto }) => {
        const seleccionada = activa === valor;
        return (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={seleccionada}
            onClick={() => onCambiar(valor)}
            className={`h-8 whitespace-nowrap border-b-2 font-sans transition-colors ${
              seleccionada ? 'border-primary-600 font-semibold text-neutral-900' : 'border-transparent text-neutral-600 hover:text-neutral-900'
            }`}
          >
            {texto}
          </button>
        );
      })}
    </div>
    {derecha && <span className="shrink-0 tabular-nums text-body-sm text-neutral-600 whitespace-nowrap">{derecha}</span>}
  </div>
);

/** Pie común de las listas con mapa (Pedidos, Flota, Almacenes): el mismo texto para el mismo gesto. */
export const TEXTO_PIE_LISTA = 'Clic: ver en el mapa · › abre el detalle';

export const PieLista: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div className="shrink-0 border-t border-neutral-200 bg-superficie px-3 py-1.5 flex items-center justify-between gap-2">
    <p className="text-body-sm text-neutral-600">{children ?? TEXTO_PIE_LISTA}</p>
  </div>
);
