import React, { useRef, useState } from 'react';
import { cn } from '../../lib/clases';
import { formatearDiaMesHora, formatearMiles, formatearPorcentaje } from '../../lib/formato';
import type { Tono } from '../ui';
import type { TramoPedidos } from './Tablero';

// Gráficos del informe de la corrida, en SVG propio (el proyecto no usa librerías de gráficos). Los colores son
// los tokens de tono (claro y oscuro); cada gráfico tiene su leyenda con cifras, un resumen para el lector de
// pantalla y un cursor con los valores exactos (heurística 1: el estado se lee sin adivinar).

const TRAZO: Record<Tono, string> = {
  neutral: 'stroke-neutral-300',
  primary: 'stroke-primary-600',
  info: 'stroke-info-600',
  ok: 'stroke-ok-600',
  warn: 'stroke-warn-500',
  critical: 'stroke-critical-600',
};

const RELLENO: Record<Tono, string> = {
  neutral: 'fill-neutral-300',
  primary: 'fill-primary-600',
  info: 'fill-info-600',
  ok: 'fill-ok-600',
  warn: 'fill-warn-500',
  critical: 'fill-critical-600',
};

const FONDO: Record<Tono, string> = {
  neutral: 'bg-neutral-300',
  primary: 'bg-primary-600',
  info: 'bg-info-600',
  ok: 'bg-ok-600',
  warn: 'bg-warn-500',
  critical: 'bg-critical-600',
};

export const MarcaLeyenda: React.FC<{ tono: Tono; forma?: 'punto' | 'linea' | 'barra' }> = ({ tono, forma = 'punto' }) => (
  <span
    aria-hidden="true"
    className={cn('inline-block shrink-0', FONDO[tono], forma === 'punto' ? 'size-2.5 rounded-full' : forma === 'linea' ? 'h-0.5 w-3.5' : 'h-2.5 w-2 rounded-sm')}
  />
);

/** Reparto de los pedidos en una dona, con una cuadrícula compacta 2×2 de estados, cifras y porcentajes al lado. */
export const DonaPedidos: React.FC<{ tramos: (TramoPedidos & { detalle: string })[] }> = ({ tramos }) => {
  const total = tramos.reduce((s, t) => s + t.cantidad, 0);
  const R = 56;
  const CIRC = 2 * Math.PI * R;
  let desplazamiento = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6">
      <svg
        width="150"
        height="150"
        viewBox="0 0 150 150"
        role="img"
        aria-label={`${formatearMiles(total)} pedidos: ${tramos.map((t) => `${t.cantidad} ${t.nombre}`).join(', ')}`}
        className="shrink-0"
      >
        <circle cx="75" cy="75" r={R} fill="none" strokeWidth="18" className="stroke-neutral-100" />
        {total > 0 &&
          tramos
            .filter((t) => t.cantidad > 0)
            .map((t) => {
              const largo = (t.cantidad / total) * CIRC;
              const arco = (
                <circle
                  key={t.nombre}
                  cx="75"
                  cy="75"
                  r={R}
                  fill="none"
                  strokeWidth="18"
                  strokeDasharray={`${largo} ${CIRC}`}
                  strokeDashoffset={-desplazamiento}
                  transform="rotate(-90 75 75)"
                  className={TRAZO[t.tono]}
                >
                  <title>{`${t.nombre}: ${t.cantidad}`}</title>
                </circle>
              );
              desplazamiento += largo;
              return arco;
            })}
        <text x="75" y="76" textAnchor="middle" className="fill-neutral-900 text-kpi font-semibold tabular-nums">
          {formatearMiles(total)}
        </text>
        <text x="75" y="95" textAnchor="middle" className="fill-neutral-600 text-caption">
          pedidos
        </text>
      </svg>
      <ul className="grid w-full flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
        {tramos.map((t) => {
          const porcentaje = total > 0 ? formatearPorcentaje((t.cantidad / total) * 100) : '0,0 %';
          return (
            <li
              key={t.nombre}
              className="flex flex-col justify-between gap-1 rounded-control border border-neutral-200 bg-neutral-50/70 px-3 py-2.5 text-body-sm"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-medium text-neutral-900">
                  <MarcaLeyenda tono={t.tono} />
                  <span className="first-letter:uppercase">{t.nombre}</span>
                </span>
                <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  <strong className="font-semibold tabular-nums text-neutral-900">{formatearMiles(t.cantidad)}</strong>
                  <span className="text-caption tabular-nums text-neutral-600">({porcentaje})</span>
                </span>
              </div>
              <span className="pl-4 text-caption text-neutral-600">{t.detalle}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const ANCHO = 720;
const MARGEN_IZQ = 34;
const MARGEN_INF = 24;

/** Rótulos del eje x: el inicio, un día por marca (si caben) y el final. */
function marcasDeDias(inicioMs: number, finMs: number) {
  const DIA = 86_400_000;
  const dias = Math.max(1, Math.round((finMs - inicioMs) / DIA));
  const paso = Math.ceil(dias / 8);
  const marcas: { ms: number; texto: string }[] = [];
  for (let d = 0; d <= dias; d += paso) {
    const ms = inicioMs + d * DIA;
    if (ms > finMs + DIA / 2) break;
    const f = new Date(ms);
    marcas.push({ ms, texto: `${String(f.getDate()).padStart(2, '0')}/${String(f.getMonth() + 1).padStart(2, '0')}` });
  }
  return marcas;
}

/** Cursor del gráfico: el índice más cercano al mouse, en el espacio del viewBox. */
function useCursor(n: number, x: (i: number) => number) {
  const ref = useRef<SVGSVGElement>(null);
  const [indice, setIndice] = useState<number | null>(null);
  const mover = (e: React.MouseEvent<SVGSVGElement>) => {
    const caja = ref.current?.getBoundingClientRect();
    if (!caja || caja.width === 0 || n === 0) return;
    const vx = ((e.clientX - caja.left) / caja.width) * ANCHO;
    let mejor = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - vx) < Math.abs(x(mejor) - vx)) mejor = i;
    setIndice(mejor);
  };
  return { ref, indice, mover, salir: () => setIndice(null) };
}

const Tooltip: React.FC<{ izquierda: number; children: React.ReactNode }> = ({ izquierda, children }) => (
  <div
    role="presentation"
    className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-control bg-inverso px-2 py-1 text-caption text-sobre-inverso shadow-overlay"
    style={{ left: `${(izquierda / ANCHO) * 100}%` }}
  >
    {children}
  </div>
);

export interface SerieLinea<T> {
  clave: keyof T & string;
  nombre: string;
  tono: Tono;
}

/** Líneas en el tiempo (pedidos en espera, unidades en ruta) con eje de días y cursor. */
export function GraficoLineas<T extends { instanteMs: number }>({ puntos, series, etiqueta }: { puntos: T[]; series: SerieLinea<T>[]; etiqueta: string }) {
  const ALTO = 200;
  const n = puntos.length;
  const valor = (p: T, clave: keyof T) => Number(p[clave]) || 0;
  const maximo = Math.max(5, Math.ceil(Math.max(...series.flatMap((s) => puntos.map((p) => valor(p, s.clave)))) / 5) * 5);
  const inicio = puntos[0]?.instanteMs ?? 0;
  const fin = puntos[n - 1]?.instanteMs ?? inicio + 1;
  const x = (i: number) => MARGEN_IZQ + ((puntos[i].instanteMs - inicio) / Math.max(1, fin - inicio)) * (ANCHO - MARGEN_IZQ);
  const xMs = (ms: number) => MARGEN_IZQ + ((ms - inicio) / Math.max(1, fin - inicio)) * (ANCHO - MARGEN_IZQ);
  const y = (v: number) => ALTO - MARGEN_INF - (v / maximo) * (ALTO - MARGEN_INF - 6);
  const { ref, indice, mover, salir } = useCursor(n, x);
  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${ANCHO} ${ALTO}`} className="block h-auto w-full overflow-visible" role="img" aria-label={etiqueta} onMouseMove={mover} onMouseLeave={salir}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={MARGEN_IZQ} x2={ANCHO} y1={y(maximo * f)} y2={y(maximo * f)} className={f === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
            <text x={MARGEN_IZQ - 6} y={y(maximo * f) + 4} textAnchor="end" className="fill-neutral-600 text-caption tabular-nums">
              {Math.round(maximo * f)}
            </text>
          </g>
        ))}
        {marcasDeDias(inicio, fin).map((m, i, todas) => (
          <text
            key={m.ms}
            x={xMs(m.ms)}
            y={ALTO - 6}
            textAnchor={i === 0 ? 'start' : i === todas.length - 1 && xMs(m.ms) > ANCHO - 30 ? 'end' : 'middle'}
            className="fill-neutral-600 text-caption tabular-nums"
          >
            {m.texto}
          </text>
        ))}
        {series.map((s) => (
          <polyline
            key={s.clave}
            fill="none"
            strokeWidth="2.2"
            strokeLinejoin="round"
            className={TRAZO[s.tono]}
            points={puntos.map((p, i) => `${x(i).toFixed(1)},${y(valor(p, s.clave)).toFixed(1)}`).join(' ')}
          />
        ))}
        {indice !== null && <line x1={x(indice)} x2={x(indice)} y1={0} y2={ALTO - MARGEN_INF} strokeDasharray="3 3" className="stroke-neutral-400" />}
      </svg>
      {indice !== null && (
        <Tooltip izquierda={x(indice)}>
          {formatearDiaMesHora(new Date(puntos[indice].instanteMs))}
          <br />
          {series.map((s) => `${s.nombre}: ${valor(puntos[indice], s.clave)}`).join(' · ')}
        </Tooltip>
      )}
    </div>
  );
}

/** Una barra por planificación (Ta), con margen respecto al eje Y, promedio visible y marcador en el pico. */
export const GraficoBarras: React.FC<{ puntos: { instanteMs: number; tiempoComputoMs: number }[]; etiqueta: string }> = ({ puntos, etiqueta }) => {
  const ALTO = 200;
  const MARGEN_SUP = 22;
  const PADDING_IZQ = 12;
  const PADDING_DER = 8;
  const n = puntos.length;
  const valores = puntos.map((p) => p.tiempoComputoMs);
  const valorMax = valores.length > 0 ? Math.max(...valores) : 0;
  const maximo = Math.max(10, Math.ceil(valorMax / 10) * 10);
  const indiceMax = valores.indexOf(valorMax);
  const promedio = valores.reduce((a, b) => a + b, 0) / Math.max(1, n);
  const inicioX = MARGEN_IZQ + PADDING_IZQ;
  const anchoUtil = ANCHO - inicioX - PADDING_DER;
  const ancho = anchoUtil / Math.max(1, n);
  const x = (i: number) => inicioX + i * ancho + ancho / 2;
  const y = (v: number) => ALTO - MARGEN_INF - (v / maximo) * (ALTO - MARGEN_INF - MARGEN_SUP);
  const inicio = puntos[0]?.instanteMs ?? 0;
  const fin = puntos[n - 1]?.instanteMs ?? inicio;
  const { ref, indice, mover, salir } = useCursor(n, x);
  const xMax = indiceMax >= 0 ? x(indiceMax) : inicioX;
  const yMax = indiceMax >= 0 ? y(valorMax) : y(0);
  const anclaMax = xMax < inicioX + 48 ? 'start' : xMax > ANCHO - 48 ? 'end' : 'middle';
  const promRedondeado = Math.round(promedio);
  const mostrarRotuloProm = Math.abs(y(promedio) - y(0)) > 14 && Math.abs(y(promedio) - y(maximo)) > 14;

  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <div className="relative">
        <svg ref={ref} viewBox={`0 0 ${ANCHO} ${ALTO}`} className="block h-auto w-full overflow-visible" role="img" aria-label={etiqueta} onMouseMove={mover} onMouseLeave={salir}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={MARGEN_IZQ} x2={ANCHO} y1={y(maximo * f)} y2={y(maximo * f)} className={f === 0 ? 'stroke-neutral-300' : 'stroke-neutral-100'} />
              <text x={MARGEN_IZQ - 6} y={y(maximo * f) + 4} textAnchor="end" className="fill-neutral-600 text-caption tabular-nums">
                {Math.round(maximo * f)}
              </text>
            </g>
          ))}
          <line x1={MARGEN_IZQ} x2={MARGEN_IZQ} y1={MARGEN_SUP - 4} y2={ALTO - MARGEN_INF} className="stroke-neutral-200" />
          {valores.map((v, i) => (
            <rect
              key={i}
              x={(inicioX + i * ancho).toFixed(2)}
              y={y(v).toFixed(1)}
              width={Math.max(1.2, ancho - 0.6).toFixed(2)}
              height={(ALTO - MARGEN_INF - y(v)).toFixed(1)}
              className={i === indiceMax ? RELLENO.warn : indice === i ? RELLENO.primary : 'fill-primary-600/35'}
            />
          ))}
          <line x1={MARGEN_IZQ} x2={ANCHO} y1={y(promedio)} y2={y(promedio)} strokeWidth="1.8" strokeDasharray="6 4" className="stroke-primary-700" />
          {mostrarRotuloProm && (
            <text x={ANCHO - 2} y={y(promedio) - 4} textAnchor="end" className="fill-primary-700 text-caption font-medium tabular-nums">
              Prom. {promRedondeado} ms
            </text>
          )}
          {indiceMax >= 0 && n > 0 && (
            <g aria-hidden="true">
              <circle cx={xMax} cy={yMax} r="3.5" className="fill-warn-500 stroke-superficie" strokeWidth="1.5" />
              <text x={xMax} y={Math.max(11, yMax - 7)} textAnchor={anclaMax} className="fill-warn-700 text-caption font-semibold tabular-nums">
                {formatearMiles(valorMax)} ms
              </text>
            </g>
          )}
          {indice !== null && <line x1={x(indice)} x2={x(indice)} y1={MARGEN_SUP - 4} y2={ALTO - MARGEN_INF} strokeDasharray="3 3" className="stroke-neutral-400" />}
          <text x={inicioX} y={ALTO - 6} className="fill-neutral-600 text-caption tabular-nums">
            {formatearDiaMesHora(new Date(inicio))}
          </text>
          <text x={ANCHO - PADDING_DER} y={ALTO - 6} textAnchor="end" className="fill-neutral-600 text-caption tabular-nums">
            {formatearDiaMesHora(new Date(fin))}
          </text>
        </svg>
        {indice !== null && (
          <Tooltip izquierda={x(indice)}>
            Planificación {indice + 1} · {formatearDiaMesHora(new Date(puntos[indice].instanteMs))}: {valores[indice]} ms
          </Tooltip>
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-neutral-700">
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2 rounded-sm bg-primary-600/35" /> Una planificación
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-3.5 bg-primary-700" /> Promedio: <b className="tabular-nums">{promRedondeado} ms</b>
        </li>
        <li className="inline-flex items-center gap-1.5">
          <MarcaLeyenda tono="warn" forma="barra" /> La más lenta: <b className="tabular-nums">{valorMax} ms</b>
        </li>
      </ul>
    </div>
  );
};
