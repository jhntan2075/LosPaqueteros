import React, { useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { ALMACENES, type IdAlmacen } from '../../config/dominio';
import { alertaStockBajo, NOMBRE_STOCK } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDesplazarAResaltado } from '../../hooks/useDesplazarAResaltado';
import { cn } from '../../lib/clases';
import { buscarPedido, enviosDeAlmacen, VENTANA_PANEL_HORAS, type SeleccionResaltable } from '../../lib/envios';
import { formatearHora } from '../../lib/formato';
import { FONDO_STOCK, TEXTO_STOCK } from '../../lib/semaforo';
import type { Coordenada } from '../../types/domain';
import type { Fraccion, SeleccionPanel } from '../../types/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { Subpestanas, TituloSeccion } from './comunes';
import { FilaFraccion, type ContextoFraccion } from './FilaFraccion';

// Pestaña "Almacenes" del panel (rúbrica 91.EvaSw E18, E19, F05) y las listas de envíos de cada almacén
// (E20 en camino, E21 por salir en las próximas 4 h, E22 entregados en las últimas 4 h).

interface ListaAlmacenesProps {
  resaltado: SeleccionResaltable | null;
  onResaltar: (objeto: SeleccionResaltable) => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
}

/** Rejilla fija de 3 celdas alineadas entre los tres almacenes (en camino, por salir, entregados). */
const Contadores: React.FC<{ enCamino: number; porSalir: number; entregadas: number; sobreFondo?: boolean }> = ({
  enCamino,
  porSalir,
  entregadas,
  sobreFondo = false,
}) => {
  const etiquetaEntregados = entregadas === 1 ? 'entregado' : 'entregados';
  const celdas = [
    { valor: enCamino, etiqueta: 'en camino' },
    { valor: porSalir, etiqueta: 'por salir' },
    { valor: entregadas, etiqueta: etiquetaEntregados },
  ];
  return (
    <span className="grid w-full grid-cols-3 gap-1.5 pt-0.5">
      {celdas.map(({ valor, etiqueta }) => (
        <span
          key={etiqueta}
          className={cn(
            'flex flex-col gap-0.5 rounded-control border px-2 py-1.5 text-left tabular-nums',
            sobreFondo
              ? 'border-neutral-200 bg-superficie'
              : valor > 0
                ? 'border-neutral-200 bg-neutral-50'
                : 'border-neutral-200 bg-neutral-50/60',
          )}
        >
          <span className={cn('text-title leading-5', valor > 0 ? 'text-neutral-900' : 'text-neutral-600')}>{valor}</span>{' '}
          <span className={cn('truncate text-body-sm leading-[14px]', valor > 0 ? 'font-medium text-neutral-700' : 'text-neutral-600')}>{etiqueta}</span>
        </span>
      ))}
    </span>
  );
};

export const ListaAlmacenes: React.FC<ListaAlmacenesProps> = ({ resaltado, onResaltar, onSeleccionar, onCentrar }) => {
  const datos = useDatosOperacion();
  const listaRef = useRef<HTMLUListElement>(null);
  const codigoResaltado = resaltado?.tipo === 'almacen' ? resaltado.codigo : null;
  useDesplazarAResaltado(listaRef, codigoResaltado ? `[data-almacen="${codigoResaltado}"]` : null);
  const envios = useMemo(
    () => Object.fromEntries(ALMACENES.map((a) => [a.id, enviosDeAlmacen(datos, a.id, datos.reloj)])) as Record<IdAlmacen, ReturnType<typeof enviosDeAlmacen>>,
    [datos],
  );

  const intermedios = datos.almacenes.filter((a) => a.id !== 'CENTRAL' && a.stock != null && a.capacidad != null);
  const stockTotal = intermedios.reduce((s, a) => s + (a.stock ?? 0), 0);
  const capacidadTotal = intermedios.reduce((s, a) => s + (a.capacidad ?? 0), 0);
  const resumenDerecha =
    capacidadTotal > 0 ? `${stockTotal}/${capacidadTotal} paq. · envíos ${VENTANA_PANEL_HORAS} h` : `envíos · ${VENTANA_PANEL_HORAS} h`;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="shrink-0 border-b border-neutral-200 bg-superficie px-3 pt-2.5 pb-2 flex flex-col gap-0.5">
        <TituloSeccion derecha={resumenDerecha}>Stock y envíos</TituloSeccion>
        <p className="text-body-sm tabular-nums text-neutral-600">Recarga automática de intermedios: 23:59</p>
      </div>

      <section aria-label="Lista de almacenes" className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5">
        <ul ref={listaRef} className="flex flex-col gap-2.5">
          {ALMACENES.map((almacen) => {
            const estado = datos.almacenes.find((a) => a.id === almacen.id);
            const central = almacen.id === 'CENTRAL';
            const nivel = estado?.nivelStock ?? null;
            const conStock = !central && estado?.stock != null && estado.capacidad != null && nivel !== null;
            const porcentaje = conStock ? Math.round(((estado.stock as number) / (estado.capacidad as number)) * 100) : null;
            const seleccionado = codigoResaltado === almacen.id;
            const stockBajo = Boolean(estado?.stockBajo);
            const { enCamino, porSalir, entregadas } = envios[almacen.id];
            const objeto: SeleccionResaltable = { tipo: 'almacen', codigo: almacen.id };
            return (
              <li
                key={almacen.id}
                data-almacen={almacen.id}
                aria-current={seleccionado ? 'true' : undefined}
                className={cn(
                  'flex items-stretch rounded-control border transition',
                  seleccionado
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-inset ring-primary-600'
                    : stockBajo
                      ? 'border-critical-600/40 bg-critical-50'
                      : 'border-neutral-200 bg-superficie',
                )}
              >
                <button
                  type="button"
                  // Primer clic: lo marca y lo centra en el mapa; con la fila ya marcada, abre su detalle.
                  onClick={() => {
                    if (seleccionado) onSeleccionar(objeto);
                    else {
                      onResaltar(objeto);
                      onCentrar(almacen.ubicacion);
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2.5 flex flex-col gap-2 text-left text-body-sm rounded-l-control hover:bg-neutral-50/70"
                >
                  <span className="flex items-center gap-2 w-full">
                    {conStock && nivel && <MarcaSemaforo nivel={nivel} titulo={NOMBRE_STOCK[nivel]} stock />}
                    <span className="font-semibold text-neutral-900">{almacen.nombre}</span>
                    <span className="tabular-nums text-neutral-600">
                      ({almacen.ubicacion.x},{almacen.ubicacion.y})
                    </span>
                  </span>
                  {central ? (
                    <span className="flex items-baseline justify-between gap-2 w-full">
                      <span className="text-title leading-6 text-neutral-900">Sin tope</span>
                      <span className="text-body-sm text-neutral-600">Abastece a toda la red</span>
                    </span>
                  ) : (
                    <span className="flex flex-col gap-1.5 w-full">
                      <span className="flex items-baseline justify-between gap-2 w-full">
                        <span className={cn('text-title leading-6 tabular-nums', conStock && nivel ? TEXTO_STOCK[nivel] : 'text-neutral-600')}>
                          {conStock ? `${estado.stock}/${estado.capacidad}` : '—'}
                          {conStock && <span className="text-body-sm font-medium text-neutral-600"> · {porcentaje} %</span>}
                        </span>
                        {conStock && nivel && <span className="text-body-sm text-neutral-600">{NOMBRE_STOCK[nivel]}</span>}
                      </span>
                      {conStock && nivel && (
                        <span className="h-2 bg-neutral-200 rounded-full overflow-hidden" aria-hidden="true">
                          <span className={cn('block h-full rounded-full', FONDO_STOCK[nivel])} style={{ width: `${Math.min(100, porcentaje ?? 0)}%` }} />
                        </span>
                      )}
                    </span>
                  )}
                  {stockBajo && (
                    <span className="text-body-sm font-medium text-critical-700">! {alertaStockBajo()} · recarga a las 23:59</span>
                  )}
                  <Contadores enCamino={enCamino.length} porSalir={porSalir.length} entregadas={entregadas.length} sobreFondo={seleccionado || stockBajo} />
                </button>
                <button
                  type="button"
                  onClick={() => onSeleccionar(objeto)}
                  aria-label={`Ver detalle del almacén ${almacen.nombre}`}
                  title="Ver detalle del almacén"
                  className="flex w-7 max-sm:w-11 shrink-0 items-center justify-center rounded-r-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="shrink-0 border-t border-neutral-200 bg-superficie px-3 py-1.5">
        <p className="text-body-sm text-neutral-600">Clic: ubica en el mapa · 2.º clic o flecha: detalle</p>
      </div>
    </div>
  );
};

// --- Envíos de un almacén (detalle) --------------------------------------------------------------

type Vista = 'enCamino' | 'porSalir' | 'entregadas';

const VACIO: Record<Vista, (desde: string) => string> = {
  enCamino: () => 'Ningún envío de este almacén va en camino ahora.',
  porSalir: () => `Ninguna unidad sale de este almacén en las próximas ${VENTANA_PANEL_HORAS} h.`,
  entregadas: (desde) => `Nada entregado desde este almacén en las últimas ${VENTANA_PANEL_HORAS} h (desde las ${desde}).`,
};

const CONTEXTO: Record<Vista, ContextoFraccion> = { enCamino: 'llegada', porSalir: 'salida', entregadas: 'entrega' };

/**
 * Subpestañas del detalle de un almacén con sus envíos: en camino (E20), por salir en las próximas 4 h (E21)
 * y entregados en las últimas 4 h (E22). Las ventanas usan el reloj simulado de la ejecución.
 */
export const EnviosAlmacen: React.FC<{ almacen: IdAlmacen; onSeleccionar: (seleccion: SeleccionPanel) => void }> = ({ almacen, onSeleccionar }) => {
  const datos = useDatosOperacion();
  const [vista, setVista] = useState<Vista>('enCamino');
  const envios = useMemo(() => enviosDeAlmacen(datos, almacen, datos.reloj), [datos, almacen]);
  const lista = envios[vista];
  const desde = formatearHora(new Date(datos.reloj.getTime() - VENTANA_PANEL_HORAS * 3_600_000));
  const elegir = (f: Fraccion) => onSeleccionar({ tipo: 'fraccion', codigo: f.codigo, pedido: f.pedido, unidad: f.unidad });
  const opciones: { valor: Vista; etiqueta: string }[] = [
    { valor: 'enCamino', etiqueta: `En camino (${envios.enCamino.length})` },
    { valor: 'porSalir', etiqueta: `Por salir · ${VENTANA_PANEL_HORAS} h (${envios.porSalir.length})` },
    { valor: 'entregadas', etiqueta: `Entregados · ${VENTANA_PANEL_HORAS} h (${envios.entregadas.length})` },
  ];
  return (
    <section aria-label="Envíos del almacén" className="border-b border-neutral-200">
      <Subpestanas opciones={opciones} activa={vista} onCambiar={setVista} etiqueta="Envíos del almacén" />
      <div role="tabpanel" className="px-3 py-1.5">
        {lista.length === 0 ? (
          <p className="text-body-sm text-neutral-600">{VACIO[vista](desde)}</p>
        ) : (
          <ul className="flex flex-col">
            {lista.map((f) => {
              const pedido = buscarPedido(datos, f.pedido);
              return (
                <FilaFraccion
                  key={f.codigo}
                  fraccion={f}
                  total={pedido?.fracciones.length ?? 1}
                  contexto={CONTEXTO[vista]}
                  ahora={datos.reloj}
                  destino={pedido?.destino}
                  onElegir={elegir}
                />
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
