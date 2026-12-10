import React, { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { RefreshCw, RotateCw } from 'lucide-react';
import { cn } from '../../lib/clases';
import { ErrorVersionNueva } from '../../lib/informePdf';
import { formatearMiles } from '../../lib/formato';
import { BarraRangos } from '../semaforo/BarraRangos';
import { Aviso, Boton, FilaDato, Indicador, PUNTO_TONO, Tarjeta, type Tono } from '../ui';
import type { FilaInforme } from './seccionesInforme';
import type { BarraDeRangos } from './textoRangos';

// Piezas del tablero de resultados, compartidas por el informe de la corrida (en vivo) y la corrida guardada:
// las dos pantallas se leen igual. Primero cómo terminó (una frase), luego las cifras y, abajo, el detalle.

/** Borde uniforme y fondo suave de la franja del veredicto por tono. */
const BANDA: Record<Tono, string> = {
  neutral: 'border-neutral-200 bg-neutral-50',
  primary: 'border-primary-600/25 bg-primary-50',
  info: 'border-info-600/25 bg-info-50',
  ok: 'border-ok-600/25 bg-ok-50',
  warn: 'border-warn-500/35 bg-warn-50',
  critical: 'border-critical-600/30 bg-critical-50',
};

/** Cómo terminó la corrida, en una frase, con el contexto debajo (escenario, periodo, duración). */
export const BandaVeredicto: React.FC<{ tono: Tono; frase: string; detalle?: React.ReactNode; children?: React.ReactNode }> = ({
  tono,
  frase,
  detalle,
  children,
}) => (
  <section aria-label="Cómo terminó la corrida" data-veredicto={tono} className={cn('rounded-card border px-4 py-3 sm:px-5', BANDA[tono])}>
    <p className="text-title-sm font-semibold text-neutral-900 text-pretty">{frase}</p>
    {detalle && <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-neutral-600">{detalle}</div>}
    {children}
  </section>
);

/**
 * Tarjeta de sección. El título va en el mismo contenedor que las filas (no en el encabezado de la Tarjeta):
 * las pruebas de la rúbrica localizan cada fila desde el título (`heading.parentElement`).
 */
export const SeccionTablero: React.FC<{ titulo: string; className?: string; children: React.ReactNode }> = ({ titulo, className, children }) => (
  <Tarjeta className={cn('h-full', className)} cuerpoClassName="flex flex-1 flex-col px-5 pb-3 pt-4">
    <h2 className="border-b border-neutral-200 pb-3 text-title-sm text-neutral-900">{titulo}</h2>
    {children}
  </Tarjeta>
);

/** `ajustar`: en un informe todo debe leerse; los valores largos bajan de línea en vez de cortarse. */
export const FilasTablero: React.FC<{ filas: FilaInforme[] }> = ({ filas }) =>
  filas.map((f) => <FilaDato key={f.etiqueta} separador ajustar etiqueta={f.etiqueta} valor={f.valor} tono={f.tono} />);

export interface CifraTablero {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: Tono;
  icono?: LucideIcon;
}

/** Cifras grandes bajo un título (h2 en el mismo contenedor, como las secciones). */
export const CifrasTablero: React.FC<{ titulo: string; cifras: CifraTablero[]; columnas: 4 | 6; children?: React.ReactNode }> = ({
  titulo,
  cifras,
  columnas,
  children,
}) => {
  const idTitulo = useId();
  return (
    <section aria-labelledby={idTitulo} className="flex flex-col gap-3">
      <h2 id={idTitulo} className="text-title-sm text-neutral-900">
        {titulo}
      </h2>
      <div className={cn('grid grid-cols-2 gap-2.5', columnas === 6 ? 'sm:grid-cols-3 xl:grid-cols-6' : 'lg:grid-cols-4')}>
        {cifras.map((c) => (
          <Indicador key={c.etiqueta} etiqueta={c.etiqueta} valor={c.valor} detalle={c.detalle} tono={c.tono} icono={c.icono} className="bg-superficie" />
        ))}
      </div>
      {children}
    </section>
  );
};

export interface TramoPedidos {
  nombre: string;
  cantidad: number;
  tono: Tono;
}

/** Reparto de los pedidos en una barra apilada; la leyenda con las cantidades es lo que se lee. */
export const BarraPedidos: React.FC<{ tramos: TramoPedidos[] }> = ({ tramos }) => {
  const total = tramos.reduce((suma, t) => suma + t.cantidad, 0);
  if (total === 0) return null;
  return (
    <div data-barra-pedidos className="flex flex-col gap-2 rounded-card border border-neutral-200 bg-superficie p-3">
      <span className="text-body-sm text-neutral-600">Reparto de los pedidos</span>
      <div aria-hidden="true" className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-neutral-100">
        {tramos
          .filter((t) => t.cantidad > 0)
          .map((t) => (
            <span key={t.nombre} className={cn('h-full', t.tono === 'neutral' ? 'bg-neutral-300' : PUNTO_TONO[t.tono])} style={{ width: `${(t.cantidad / total) * 100}%` }} />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
        {tramos.map((t) => (
          <li key={t.nombre} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2 rounded-full', t.tono === 'neutral' ? 'bg-neutral-300' : PUNTO_TONO[t.tono])} />
            <span className="font-semibold tabular-nums text-neutral-900">{formatearMiles(t.cantidad)}</span>
            <span className="text-neutral-600">{t.nombre}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Los semáforos de la corrida como barras de color con su texto completo. */
export const BarrasSemaforos: React.FC<{ barras: BarraDeRangos[] }> = ({ barras }) => (
  <div className="flex flex-col divide-y divide-dashed divide-neutral-200">
    {barras.map((barra) => (
      <BarraRangos key={barra.etiqueta} barra={barra} />
    ))}
  </div>
);

/**
 * Error al exportar el PDF. Si el módulo de jsPDF ya no está en el servidor (se desplegó una versión nueva después
 * de abrir la página), reintentar fallaría igual: se ofrece recargar.
 */
export const AvisoErrorPdf: React.FC<{ error: unknown; onReintentar: () => void; onCerrar: () => void; className?: string }> = ({
  error,
  onReintentar,
  onCerrar,
  className,
}) => {
  const versionNueva = error instanceof ErrorVersionNueva;
  return (
    <Aviso
      tono="critical"
      role="alert"
      className={className}
      onCerrar={onCerrar}
      accion={
        versionNueva ? (
          <Boton variante="secundario" tamano="sm" icono={RotateCw} onClick={() => window.location.reload()}>
            Recargar página
          </Boton>
        ) : (
          <Boton variante="secundario" tamano="sm" icono={RefreshCw} onClick={onReintentar}>
            Reintentar
          </Boton>
        )
      }
    >
      {versionNueva ? (error as ErrorVersionNueva).message : 'No se pudo generar el PDF del informe.'}
    </Aviso>
  );
};
