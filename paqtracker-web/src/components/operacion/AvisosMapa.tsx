import React, { useState } from 'react';
import { motivoRescate, textoRescate } from '../../lib/operacion';
import type { UnidadOperacion } from '../../types/operacion';

// Lo que flota sobre un mapa, en Operación y en la corrida: una sola columna centrada bajo el buscador, para que
// los avisos y las píldoras nunca se superpongan.

const CLASE_PILDORA =
  'pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border border-neutral-200 bg-superficie pl-3 pr-1 text-body-sm text-neutral-900 shadow-xs whitespace-nowrap';
const CLASE_CERRAR = 'size-6 rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900';

/** `solape`: ancho que tapa el panel flotante; la columna se centra en lo que queda libre. */
export const ColumnaAvisos: React.FC<{ solape: number; children: React.ReactNode }> = ({ solape, children }) => (
  <div
    className="pointer-events-none absolute left-1/2 top-14 z-10 flex max-w-[calc(100%-96px)] -translate-x-1/2 flex-col items-center gap-1.5"
    style={solape > 0 ? { left: `calc(50% - ${solape / 2}px)` } : undefined}
  >
    {children}
  </div>
);

export const Pildora: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className={CLASE_PILDORA}>{children}</div>;

/** Total de Estado que el mapa está resaltando. */
export const PildoraResaltado: React.FC<{ etiqueta: string; onQuitar: () => void; conEsc?: boolean }> = ({ etiqueta, onQuitar, conEsc = true }) => (
  <Pildora>
    <span role="status">Resaltado: {etiqueta}</span>
    <button type="button" onClick={onQuitar} aria-label="Quitar resaltado" title={conEsc ? 'Quitar (Esc)' : 'Quitar'} className={CLASE_CERRAR}>
      ✕
    </button>
  </Pildora>
);

/** Avisos de avería que se nombran sobre el mapa; el resto se resume en una píldora "+N avisos más". */
const MAX_AVISOS_AVERIA = 2;
const enMinuscula = (texto: string) => texto.charAt(0).toLowerCase() + texto.slice(1);

interface AvisoAveria {
  /** Identifica el aviso para descartarlo: unidad, qué hace y desde cuándo (una avería nueva vuelve a avisar). */
  clave: string;
  /** Unidad que se abre al tocar el aviso. */
  codigo: string;
  texto: string;
  detalle: string;
}

/** Lo que el operador debe entender de las averías en curso: quién rescata a quién, o quién espera y sigue sola. */
function avisosDeAveria(flota: UnidadOperacion[]): AvisoAveria[] {
  const rescates = flota.flatMap((u): AvisoAveria[] => {
    if (!u.rescate) return [];
    const tipo = u.rescate.tipoAveria ? ` (avería tipo ${u.rescate.tipoAveria})` : '';
    return [{ clave: `rescate:${u.codigo}:${u.rescate.unidadAveriada}`, codigo: u.codigo, texto: `${enMinuscula(textoRescate(u.rescate))}${tipo}`, detalle: motivoRescate(u.rescate) }];
  });
  // Tipo 1 con carga y sin trasbordo ni respaldo: la misma unidad entregará cuando la reparen.
  const esperas = flota.flatMap((u): AvisoAveria[] => {
    if (u.estado !== 'AVERIADA' || u.averia?.tipo !== 1 || u.paradas.length === 0 || u.rescatadaPor || u.respaldadaPor) return [];
    const pedidos = [...new Set(u.paradas.map((p) => p.pedido))];
    return [
      {
        clave: `espera:${u.codigo}:${u.averia.desde.getTime()}`,
        codigo: u.codigo,
        texto: `avería tipo 1 · espera la reparación y entrega ella misma ${pedidos.length === 1 ? pedidos[0] : `${pedidos.length} pedidos`}`,
        detalle: `Conserva su carga (${pedidos.join(', ')}): no hace falta otra unidad`,
      },
    ];
  });
  return [...rescates, ...esperas];
}

/**
 * Averías en curso explicadas sobre el mapa (revisión 5D): un trasbordo (una unidad se desvía hacia otra) o una
 * avería tipo 1 en que la misma unidad sigue con sus pedidos. Tocar el aviso abre la unidad; la ✕ lo descarta.
 */
export const AvisosAveria: React.FC<{ flota: UnidadOperacion[]; onVer: (codigo: string) => void }> = ({ flota, onVer }) => {
  const [descartados, setDescartados] = useState<ReadonlySet<string>>(new Set());
  const avisos = avisosDeAveria(flota).filter((a) => !descartados.has(a.clave));
  if (avisos.length === 0) return null;
  const resto = avisos.length - MAX_AVISOS_AVERIA;
  const descartar = (claves: string[]) => setDescartados((previos) => new Set([...previos, ...claves]));
  return (
    <>
      {avisos.slice(0, MAX_AVISOS_AVERIA).map((a) => (
        <div key={a.clave} className={`${CLASE_PILDORA} border-warn-500 bg-warn-50`}>
          <button type="button" onClick={() => onVer(a.codigo)} title={a.detalle} className="flex items-center gap-1.5 hover:underline">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warn-500" />
            <span role="status">
              <span className="font-semibold">{a.codigo}</span> · {a.texto}
            </span>
          </button>
          <button type="button" onClick={() => descartar([a.clave])} aria-label={`Cerrar aviso de ${a.codigo}`} title="Cerrar" className={CLASE_CERRAR}>
            ✕
          </button>
        </div>
      ))}
      {resto > 0 && (
        <Pildora>
          <span>
            +{resto} {resto === 1 ? 'aviso' : 'avisos'} de avería más
          </span>
          <button type="button" onClick={() => descartar(avisos.map((a) => a.clave))} aria-label="Cerrar todos los avisos de avería" title="Cerrar todos" className={CLASE_CERRAR}>
            ✕
          </button>
        </Pildora>
      )}
    </>
  );
};

/** Unidad que la cámara sigue. */
export const PildoraSiguiendo: React.FC<{ codigo: string; onDejar: () => void }> = ({ codigo, onDejar }) => (
  <Pildora>
    <span role="status" aria-label={`Siguiendo ${codigo}`}>
      Siguiendo {codigo}
    </span>
    <button type="button" onClick={onDejar} aria-label="Dejar de seguir" className={CLASE_CERRAR}>
      ✕
    </button>
  </Pildora>
);
