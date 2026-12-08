import React, { useState } from 'react';
import { AlertTriangle, ChevronRight, ClipboardList, Download, Package, Pause, Play, Route, Search, SlidersHorizontal, X, type LucideIcon } from 'lucide-react';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useVistaBitacora, type FiltroBitacora as Filtro } from '../../hooks/useVistaBitacora';
import { cn } from '../../lib/clases';
import type { CategoriaEvento, DatosOperacion, EventoBitacora, SeleccionPanel } from '../../types/operacion';
import { CLASE_BOTON_COMPACTO, CLASE_BUSCADOR, ChipFiltro, GrupoSegmentado, OpcionSegmentada } from '../ui';
import { TituloSeccion } from './comunes';

// OP-09 · Eventos (Figma 1:4555). Rediseñada con barra de severidad + ícono y etiqueta de categoría (A+B).

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'INCIDENCIA', etiqueta: 'Incidencias' },
  { valor: 'PLANIFICADOR', etiqueta: 'Planificador' },
  { valor: 'PEDIDO', etiqueta: 'Pedidos' },
  { valor: 'ENTREGA', etiqueta: 'Entregas' },
  { valor: 'OPERACION', etiqueta: 'Operación' },
];

const ETIQUETA_CATEGORIA: Record<CategoriaEvento, string> = {
  INCIDENCIA: 'Incidencia',
  PLANIFICADOR: 'Planificador',
  PEDIDO: 'Pedido',
  ENTREGA: 'Entrega',
  OPERACION: 'Operación',
};
const COLOR_BARRA: Record<EventoBitacora['color'], string> = {
  rojo: 'bg-critical-600',
  ambar: 'bg-warn-500',
  azul: 'bg-primary-600',
  gris: 'bg-neutral-400',
};

const ICONO_CATEGORIA: Record<CategoriaEvento, LucideIcon> = {
  INCIDENCIA: AlertTriangle,
  PLANIFICADOR: Route,
  PEDIDO: ClipboardList,
  ENTREGA: Package,
  OPERACION: SlidersHorizontal,
};

/** Ventana de "N eventos en los últimos 30 min simulados", contada desde el reloj de la ejecución. */
const VENTANA_RECIENTES_MS = 30 * 60_000;

function exportarCsv(eventos: EventoBitacora[]) {
  const filas = [['Hora', 'Evento', 'Detalle', 'Categoría'], ...eventos.map((e) => [e.hora, e.titulo, e.detalle, e.categoria])];
  const csv = filas.map((fila) => fila.map((celda) => `"${celda.replace(/"/g, '""')}"`).join(',')).join('\n');
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  enlace.download = 'eventos.csv';
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 0);
}

/**
 * Código de pedido (`P-35372` o `#1001`) o de unidad (`A-01`) mencionado en el evento, si ese objeto sigue
 * existiendo en el estado en vivo.
 */
function referenciaDeEvento(evento: EventoBitacora, datos: DatosOperacion): SeleccionPanel | null {
  const texto = `${evento.titulo} ${evento.detalle}`;
  const pedido = texto.match(/\bP-\d+\b|#\d+/)?.[0];
  if (pedido && datos.pedidos[pedido]) return { tipo: 'pedido', codigo: pedido };
  const unidad = texto.match(/\b[ABM]-\d{2,}\b/)?.[0];
  if (unidad && datos.flota.some((u) => u.codigo === unidad)) return { tipo: 'vehiculo', codigo: unidad };
  return null;
}

const coincideEvento = (evento: EventoBitacora, termino: string): boolean => {
  const q = termino.trim().toLowerCase();
  if (q === '') return true;
  return (
    evento.titulo.toLowerCase().includes(q) ||
    evento.detalle.toLowerCase().includes(q) ||
    ETIQUETA_CATEGORIA[evento.categoria].toLowerCase().includes(q) ||
    evento.hora.toLowerCase().includes(q)
  );
};

/** Pestaña "Eventos" del panel lateral del mapa (Operación y corrida de simulación). */
export const BitacoraEventos: React.FC<{
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  /** Vista guardada por quien contiene la lista (ver useVistaBitacora); sin ella, la lista guarda la suya. */
  vista?: ReturnType<typeof useVistaBitacora>;
}> = ({ onSeleccionar, vista: vistaExterna }) => {
  const vistaPropia = useVistaBitacora();
  const [{ filtro, verTodos, termino }, setVista] = vistaExterna ?? vistaPropia;
  const setFiltro = (valor: Filtro) => setVista((v) => ({ ...v, filtro: valor }));
  const setVerTodos = (valor: boolean) => setVista((v) => ({ ...v, verTodos: valor }));
  const setTermino = (valor: string) => setVista((v) => ({ ...v, termino: valor }));
  // "Pausar" fija los eventos visibles para leerlos sin que se desplacen con los nuevos.
  const [congelados, setCongelados] = useState<EventoBitacora[] | null>(null);

  const datos = useDatosOperacion();
  const { eventos, reloj } = datos;
  const fuente = congelados ?? eventos;
  // Con la lista en pausa, los eventos que llegaron después de congelarla.
  const nuevos = congelados ? eventos.filter((e) => !congelados.some((c) => c.id === e.id)).length : 0;
  const recientes = fuente.filter((e) => reloj.getTime() - e.instanteMs <= VENTANA_RECIENTES_MS);
  const base = verTodos ? fuente : recientes;
  const porTexto = termino.trim() === '' ? base : base.filter((e) => coincideEvento(e, termino));
  const visibles = filtro === 'TODOS' ? porTexto : porTexto.filter((e) => e.categoria === filtro);

  const hayOperacion = fuente.some((e) => e.categoria === 'OPERACION') || filtro === 'OPERACION';
  const filtrosVisibles = FILTROS.filter((f) => f.valor !== 'OPERACION' || hayOperacion);

  const descripcionVentana = verTodos
    ? 'Todos los eventos registrados'
    : `En los últimos 30 min${datos.tipoEscenario === 'DIA_A_DIA' ? '' : ' simulados'}`;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="shrink-0 border-b border-neutral-200 bg-superficie px-3 pt-2.5 pb-2 flex flex-col gap-2">
        <TituloSeccion>{`${visibles.length} ${visibles.length === 1 ? 'evento' : 'eventos'}`}</TituloSeccion>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 size-3.5 text-neutral-600" aria-hidden="true" />
          <input
            type="search"
            value={termino}
            onChange={(e) => setTermino(e.target.value)}
            placeholder="Buscar evento, pedido o unidad"
            aria-label="Buscar en eventos"
            className={`${CLASE_BUSCADOR} pl-7`}
          />
          {termino !== '' && (
            <button
              type="button"
              onClick={() => setTermino('')}
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
              className="absolute right-1 flex size-6 items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar eventos">
          {filtrosVisibles.map(({ valor, etiqueta }) => {
            const cantidad = valor === 'TODOS' ? porTexto.length : porTexto.filter((e) => e.categoria === valor).length;
            return (
              <ChipFiltro key={valor} seleccionado={filtro === valor} conteo={cantidad} onClick={() => setFiltro(valor)}>
                {etiqueta}
              </ChipFiltro>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
          <GrupoSegmentado aria-label="Ventana de eventos">
            <OpcionSegmentada seleccionado={!verTodos} onClick={() => setVerTodos(false)}>
              Últimos 30 min
            </OpcionSegmentada>
            <OpcionSegmentada seleccionado={verTodos} onClick={() => setVerTodos(true)}>
              Todos
            </OpcionSegmentada>
          </GrupoSegmentado>
          <button
            type="button"
            aria-pressed={congelados !== null}
            onClick={() => setCongelados(congelados ? null : [...eventos])}
            className={cn(
              CLASE_BOTON_COMPACTO,
              congelados && 'border-warn-500/40 bg-warn-50 font-semibold text-warn-700 hover:bg-warn-50',
            )}
          >
            {congelados ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
            {congelados ? `Reanudar · ${nuevos} ${nuevos === 1 ? 'nuevo' : 'nuevos'}` : 'Pausar'}
          </button>
        </div>

        <p className="font-sans text-body-sm text-neutral-600 tabular-nums">
          {descripcionVentana}
          {congelados && ' · en pausa'}
        </p>
      </div>

      <ol className="flex-1 min-h-0 overflow-y-auto" aria-label="Eventos">
        {visibles.map((e, i) => {
          const referencia = referenciaDeEvento(e, datos);
          const Icono = ICONO_CATEGORIA[e.categoria];
          const contenido = (
            <>
              <span className={cn('w-1 self-stretch rounded-full shrink-0', COLOR_BARRA[e.color])} />
              <span className="flex-1 min-w-0 flex flex-col gap-0.5 text-left">
                <span className="flex flex-wrap items-center gap-1.5 w-full">
                  <Icono className="size-3.5 shrink-0 text-neutral-600" aria-hidden />
                  <span className="font-sans font-semibold text-body-sm text-neutral-900">{e.titulo}</span>
                  <span className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-px font-sans text-body-sm leading-[16px] text-neutral-700">
                    {ETIQUETA_CATEGORIA[e.categoria]}
                  </span>
                  <time className="ml-auto tabular-nums text-body-sm text-neutral-600 whitespace-nowrap">{e.hora}</time>
                </span>
                <span className="font-sans text-body-sm text-neutral-600 leading-snug">{e.detalle}</span>
              </span>
              {referencia && <ChevronRight className="size-4 shrink-0 self-center text-neutral-500" aria-hidden="true" />}
            </>
          );
          return (
            <li key={e.id} className={cn('border-b border-neutral-100 last:border-b-0', i === 0 && !congelados && 'bg-primary-50/40')}>
              {referencia ? (
                <button
                  type="button"
                  onClick={() => onSeleccionar(referencia)}
                  title="Abrir detalle"
                  className="flex w-full items-stretch gap-2.5 px-3 py-2.5 text-left hover:bg-neutral-50 transition"
                >
                  {contenido}
                </button>
              ) : (
                <div className="flex items-stretch gap-2.5 px-3 py-2.5">{contenido}</div>
              )}
            </li>
          );
        })}
        {visibles.length === 0 && (
          <li className="px-3 py-4 flex flex-col items-start gap-1.5 font-sans text-body-sm text-neutral-600">
            <span>{termino.trim() !== '' ? 'Ningún evento coincide con la búsqueda.' : 'No hay eventos con este filtro.'}</span>
            {(filtro !== 'TODOS' || termino.trim() !== '') && (
              <button
                type="button"
                onClick={() => setVista((v) => ({ ...v, filtro: 'TODOS', termino: '' }))}
                className="font-medium text-primary-600 hover:underline"
              >
                Quitar filtro y búsqueda
              </button>
            )}
            {!verTodos && fuente.length > 0 && termino.trim() === '' && (
              <button type="button" onClick={() => setVerTodos(true)} className="font-medium text-primary-600 hover:underline">
                Ver todos los eventos ({fuente.length})
              </button>
            )}
          </li>
        )}
      </ol>

      <div className="shrink-0 border-t border-neutral-200 bg-superficie px-3 py-1.5 flex items-center justify-between gap-2 text-body-sm">
        <span className="text-neutral-600">Un evento con › abre su detalle</span>
        <button
          type="button"
          disabled={visibles.length === 0}
          onClick={() => exportarCsv(visibles)}
          className="inline-flex items-center gap-1 font-sans font-medium text-primary-600 hover:underline disabled:cursor-not-allowed disabled:text-neutral-400 disabled:no-underline"
        >
          <Download className="size-3.5" aria-hidden="true" />
          Exportar CSV
        </button>
      </div>
    </div>
  );
};
