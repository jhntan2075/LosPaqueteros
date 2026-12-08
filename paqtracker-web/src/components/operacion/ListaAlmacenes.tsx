import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Clock } from 'lucide-react';
import { ALMACENES, type IdAlmacen } from '../../config/dominio';
import { alertaStockBajo, NOMBRE_STOCK } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDesplazarAResaltado } from '../../hooks/useDesplazarAResaltado';
import { cn } from '../../lib/clases';
import { buscarPedido, enviosDeAlmacen, paquetes, VENTANA_PANEL_HORAS, type ResumenEnviosAlmacen, type SeleccionResaltable } from '../../lib/envios';
import { mismoFoco, type FocoOperacion } from '../../lib/focoOperacion';
import { formatearHora, formatearRelativo } from '../../lib/formato';
import { FONDO_STOCK, TEXTO_STOCK } from '../../lib/semaforo';
import type { Coordenada } from '../../types/domain';
import type { Fraccion, ListaEnvios, SeleccionPanel } from '../../types/operacion';
import { SiluetaUnidad } from '../map/SiluetaUnidad';
import { MarcaSemaforo } from '../map/simbolos';
import { BarraAvance } from '../ui';
import { PieLista, Subpestanas, TituloSeccion } from './comunes';
import { FilaFraccion, type ContextoFraccion } from './FilaFraccion';

// Pestaña "Almacenes" del panel (rúbrica 91.EvaSw E18, E19, F05) y las listas de envíos de cada almacén
// (E20 en camino, E21 por salir en las próximas 4 h, E22 entregados en las últimas 4 h).
//
// La tarjeta se lee en tres niveles: quién y cómo está (nombre, semáforo, barra), cuánto hay (stock sobre
// capacidad) y qué se mueve (tres contadores que son botones). Pulsar un contador despliega bajo la tarjeta
// las unidades que lo explican y las resalta en el mapa, con el mismo "foco" de los totales de Resumen.

interface ListaAlmacenesProps {
  resaltado: SeleccionResaltable | null;
  onResaltar: (objeto: SeleccionResaltable) => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  /** Lo que resalta el mapa y qué lista de envíos está desplegada. Sin ellos la lista lo recuerda por su cuenta. */
  foco?: FocoOperacion | null;
  onElegir?: (foco: FocoOperacion) => void;
}

/** Unidades que muestra una lista desplegada; el resto se ve en el detalle del almacén. */
const UNIDADES_VISIBLES = 4;

const LISTAS: { valor: ListaEnvios; etiqueta: string; titulo: string }[] = [
  { valor: 'enCamino', etiqueta: 'en camino', titulo: 'En camino' },
  { valor: 'porSalir', etiqueta: `por salir · ${VENTANA_PANEL_HORAS} h`, titulo: `Por salir en ${VENTANA_PANEL_HORAS} h` },
  { valor: 'entregadas', etiqueta: `entregados · ${VENTANA_PANEL_HORAS} h`, titulo: `Entregados en ${VENTANA_PANEL_HORAS} h` },
];

/** Una unidad con todo lo que lleva en la lista: sus envíos agrupados y la hora que importa en esa lista. */
interface UnidadDeLista {
  unidad: string;
  envios: Fraccion[];
  paquetes: number;
  /** Salida (por salir) o llegada (en camino, entregados) más próxima de la lista. */
  hora: Date;
}

/** Agrupa los envíos por unidad conservando el orden de la lista (ya viene por la hora que corresponde). */
function agruparPorUnidad(fracciones: Fraccion[], lista: ListaEnvios): UnidadDeLista[] {
  const grupos = new Map<string, UnidadDeLista>();
  for (const f of fracciones) {
    const grupo = grupos.get(f.unidad);
    if (grupo) {
      grupo.envios.push(f);
      grupo.paquetes += f.cantidad;
    } else {
      grupos.set(f.unidad, { unidad: f.unidad, envios: [f], paquetes: f.cantidad, hora: lista === 'porSalir' ? f.salida : f.llegada });
    }
  }
  return [...grupos.values()];
}

const plural = (n: number, singular: string, pluralTexto: string) => `${n} ${n === 1 ? singular : pluralTexto}`;

/** Los tres contadores de envíos de un almacén: las mismas celdas de los totales de Resumen. */
const Contadores: React.FC<{
  almacen: IdAlmacen;
  nombre: string;
  envios: ResumenEnviosAlmacen;
  abierta: ListaEnvios | null;
  sobreFondo?: boolean;
  onElegir: (lista: ListaEnvios) => void;
}> = ({ almacen, nombre, envios, abierta, sobreFondo = false, onElegir }) => (
  <div role="group" aria-label={`Envíos de ${nombre}`} className="grid w-full grid-cols-[minmax(min-content,0.9fr)_minmax(min-content,1.2fr)_minmax(min-content,1.3fr)] gap-1.5">
    {LISTAS.map(({ valor, etiqueta }) => {
      const cantidad = envios[valor].length;
      const elegida = abierta === valor;
      const texto = valor === 'entregadas' && cantidad === 1 ? etiqueta.replace('entregados', 'entregado') : etiqueta;
      // Si la columna no alcanza, el rótulo baja de renglón por «· 4 h» en vez de cortarse con puntos suspensivos.
      const partes = texto.split(' · ');
      return (
        <button
          key={valor}
          type="button"
          disabled={cantidad === 0}
          aria-expanded={elegida}
          aria-controls={elegida ? `envios-${almacen}` : undefined}
          title={cantidad === 0 ? 'Ninguno por ahora' : elegida ? 'Ocultar la lista' : 'Ver qué unidades son y resaltarlas en el mapa'}
          onClick={() => onElegir(valor)}
          className={cn(
            'group relative flex min-w-0 flex-col rounded-control border py-1 pl-2 pr-1.5 text-left tabular-nums transition outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
            elegida
              ? 'border-primary-600 bg-primary-50'
              : cantidad === 0
                ? cn('cursor-default border-neutral-200', sobreFondo ? 'bg-superficie' : 'bg-neutral-50/60')
                : cn('border-neutral-200 hover:border-primary-600', sobreFondo ? 'bg-superficie' : 'bg-neutral-50 hover:bg-primary-50/40'),
          )}
        >
          <span className={cn('text-body font-semibold leading-[18px]', elegida ? 'text-primary-700' : cantidad === 0 ? 'text-neutral-500' : 'text-neutral-900')}>
            {cantidad}
          </span>{' '}
          <span className={cn('text-body-sm leading-[14px]', elegida ? 'text-primary-700' : cantidad === 0 ? 'text-neutral-500' : 'text-neutral-600')}>
            {partes.map((parte, i) => (
              <React.Fragment key={parte}>
                {i > 0 && ' '}
                <span className="whitespace-nowrap">{i > 0 ? `· ${parte}` : parte}</span>
              </React.Fragment>
            ))}
          </span>
          {cantidad > 0 && (
            <ChevronDown
              aria-hidden="true"
              className={cn('absolute right-1.5 top-1.5 size-3 transition-transform', elegida ? 'rotate-180 text-primary-600' : 'text-neutral-400 group-hover:text-primary-600')}
            />
          )}
        </button>
      );
    })}
  </div>
);

/** Lista desplegada bajo la tarjeta: las unidades de un contador, por hora, con su silueta y su destino. */
const ListaDesplegada: React.FC<{
  almacen: IdAlmacen;
  nombre: string;
  lista: ListaEnvios;
  fracciones: Fraccion[];
  resaltado: SeleccionResaltable | null;
  onResaltar: (objeto: SeleccionResaltable) => void;
  onVerDetalle: () => void;
}> = ({ almacen, nombre, lista, fracciones, resaltado, onResaltar, onVerDetalle }) => {
  const datos = useDatosOperacion();
  const unidades = agruparPorUnidad(fracciones, lista);
  const { titulo } = LISTAS.find((l) => l.valor === lista)!;
  const hacia = (u: UnidadDeLista) => {
    if (u.envios.length > 1) return `${u.envios.length} destinos`;
    const destino = buscarPedido(datos, u.envios[0].pedido)?.destino;
    return destino ? `(${destino.x},${destino.y})` : '';
  };
  return (
    <div id={`envios-${almacen}`} role="region" aria-label={`${titulo} · ${nombre}`} className="rounded-b-control border-t border-neutral-200 bg-neutral-50">
      <p className="flex items-baseline gap-2 px-3 pb-1 pt-2 text-body-sm text-neutral-600">
        <b className="font-semibold text-neutral-900">{titulo}</b>
        <span className="tabular-nums">
          {plural(unidades.length, 'unidad', 'unidades')} · {paquetes(fracciones)} paq.
        </span>
      </p>
      <ul>
        {unidades.slice(0, UNIDADES_VISIBLES).map((u) => {
          const marcada = resaltado?.tipo === 'vehiculo' && resaltado.codigo === u.unidad;
          return (
            <li key={u.unidad} data-unidad={u.unidad} className="border-t border-neutral-100">
              <button
                type="button"
                aria-pressed={marcada}
                onClick={() => onResaltar({ tipo: 'vehiculo', codigo: u.unidad })}
                className={cn(
                  'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-1.5 text-left text-body-sm transition',
                  marcada ? 'bg-primary-50 ring-1 ring-inset ring-primary-600' : 'hover:bg-superficie',
                )}
              >
                <span className="flex min-w-[62px] items-center gap-1.5 font-semibold tabular-nums text-neutral-900">
                  <SiluetaUnidad codigo={u.unidad} escala={0.86} />
                  {u.unidad}
                </span>
                <span className="truncate tabular-nums text-neutral-600">
                  {u.paquetes} paq. · {plural(u.envios.length, 'envío', 'envíos')} · → {hacia(u)}
                </span>
                <span className="flex flex-col items-end tabular-nums leading-4">
                  <b className="font-semibold text-neutral-900">{formatearHora(u.hora)}</b>
                  <span className="text-body-sm leading-[14px] text-neutral-600">{formatearRelativo(u.hora, datos.reloj)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onVerDetalle}
        className="flex w-full items-center gap-1 rounded-b-control border-t border-neutral-100 px-3 pb-2 pt-1.5 text-left text-body-sm font-semibold text-primary-700 hover:underline"
      >
        {unidades.length > UNIDADES_VISIBLES
          ? `Ver las ${unidades.length} unidades y ${plural(fracciones.length, 'envío', 'envíos')}`
          : `Ver ${fracciones.length === 1 ? 'el envío' : `los ${fracciones.length} envíos`} en el detalle`}
        <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );
};

export const ListaAlmacenes: React.FC<ListaAlmacenesProps> = ({ resaltado, onResaltar, onSeleccionar, onCentrar, foco, onElegir }) => {
  const datos = useDatosOperacion();
  const listaRef = useRef<HTMLUListElement>(null);
  const codigoResaltado = resaltado?.tipo === 'almacen' ? resaltado.codigo : null;
  useDesplazarAResaltado(listaRef, codigoResaltado ? `[data-almacen="${codigoResaltado}"]` : null);
  const envios = useMemo(
    () => Object.fromEntries(ALMACENES.map((a) => [a.id, enviosDeAlmacen(datos, a.id, datos.reloj)])) as Record<IdAlmacen, ResumenEnviosAlmacen>,
    [datos],
  );
  // Sin el foco del módulo (pruebas de un componente suelto) la lista desplegada se recuerda aquí.
  const [focoLocal, setFocoLocal] = useState<FocoOperacion | null>(null);
  const focoActual = onElegir ? (foco ?? null) : focoLocal;
  const elegirFoco = onElegir ?? ((elegido: FocoOperacion) => setFocoLocal((anterior) => (mismoFoco(anterior, elegido) ? null : elegido)));

  const intermedios = datos.almacenes.filter((a) => a.id !== 'CENTRAL' && a.stock != null && a.capacidad != null);
  const stockTotal = intermedios.reduce((s, a) => s + (a.stock ?? 0), 0);
  const capacidadTotal = intermedios.reduce((s, a) => s + (a.capacidad ?? 0), 0);
  const resumenDerecha =
    capacidadTotal > 0 ? `${stockTotal}/${capacidadTotal} paq.` : undefined;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="shrink-0 border-b border-neutral-200 bg-superficie px-3 pt-2.5 pb-2 flex flex-col gap-0.5">
        <TituloSeccion derecha={resumenDerecha}>Stock de los almacenes</TituloSeccion>
        <p className="text-body-sm tabular-nums text-neutral-600">Recarga automática de intermedios: 23:59</p>
      </div>

      <section aria-label="Lista de almacenes" className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5">
        <ul ref={listaRef} className="flex flex-col gap-2">
          {ALMACENES.map((almacen) => {
            const estado = datos.almacenes.find((a) => a.id === almacen.id);
            const central = almacen.id === 'CENTRAL';
            const nivel = estado?.nivelStock ?? null;
            const conStock = !central && estado?.stock != null && estado.capacidad != null && nivel !== null;
            const porcentaje = conStock ? Math.round(((estado.stock as number) / (estado.capacidad as number)) * 100) : null;
            const seleccionado = codigoResaltado === almacen.id;
            const stockBajo = Boolean(estado?.stockBajo);
            const { porSalir } = envios[almacen.id];
            const objeto: SeleccionResaltable = { tipo: 'almacen', codigo: almacen.id };
            // La lista desplegada es la del foco: una a la vez en todo el panel, la misma que resalta el mapa.
            const abierta = focoActual?.tipo === 'envios' && focoActual.almacen === almacen.id ? focoActual.lista : null;
            const desplegada = abierta !== null && envios[almacen.id][abierta].length > 0 ? abierta : null;
            const proxima = porSalir[0];
            return (
              <li
                key={almacen.id}
                data-almacen={almacen.id}
                aria-current={seleccionado ? 'true' : undefined}
                className={cn(
                  'flex flex-col rounded-control border transition',
                  // Seleccionada: el mismo contorno de 1 px azul de las filas de Pedidos y Flota.
                  seleccionado
                    ? 'border-primary-600 bg-primary-50'
                    : stockBajo
                      ? 'border-critical-600/40 bg-critical-50'
                      : 'border-neutral-200 bg-superficie',
                )}
              >
                <div className="flex items-stretch">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <button
                      type="button"
                      // Clic: lo marca y lo centra en el mapa. El detalle se abre con la flecha de la tarjeta.
                      onClick={() => {
                        onResaltar(objeto);
                        onCentrar(almacen.ubicacion);
                      }}
                      className={cn(
                        'flex w-full flex-col gap-1.5 rounded-tl-control pb-0.5 pl-3 pr-1 pt-2.5 text-left text-body-sm',
                        !seleccionado && 'hover:bg-neutral-50/70',
                      )}
                    >
                      <span className="flex w-full items-center gap-2">
                        {conStock && nivel && <MarcaSemaforo nivel={nivel} titulo={NOMBRE_STOCK[nivel]} stock />}
                        <span className="text-title-sm font-semibold text-neutral-900">{almacen.nombre}</span>
                        <span className="tabular-nums text-neutral-600">
                          ({almacen.ubicacion.x},{almacen.ubicacion.y})
                        </span>
                      </span>
                      {central ? (
                        <span className="flex w-full items-baseline gap-2">
                          <span className="font-medium text-neutral-900">Sin tope</span>
                          <span className="text-neutral-600">Abastece a toda la red</span>
                        </span>
                      ) : (
                        <span className="flex w-full flex-col gap-1.5">
                          <span className="flex w-full items-baseline gap-2">
                            <span className="tabular-nums">
                              {/* El color de la cifra y el texto de estado solo aparecen cuando algo pide atención: el verde se calla. */}
                              <b className={cn('text-body font-semibold', conStock && nivel && nivel !== 'VERDE' ? TEXTO_STOCK[nivel] : 'text-neutral-900')}>
                                {conStock ? estado.stock : '—'}
                              </b>
                              {conStock && <span className="text-neutral-600">/{estado.capacidad} paq.</span>}
                            </span>
                            {conStock && nivel && nivel !== 'VERDE' && <span className={cn('font-semibold', TEXTO_STOCK[nivel])}>{NOMBRE_STOCK[nivel]}</span>}
                            {conStock && <span className="ml-auto tabular-nums text-neutral-600">{porcentaje} %</span>}
                          </span>
                          {conStock && nivel && <BarraAvance fraccion={(porcentaje ?? 0) / 100} relleno={FONDO_STOCK[nivel]} />}
                        </span>
                      )}
                    </button>
                    <div className="flex flex-col gap-1.5 pb-2.5 pl-3 pr-1 pt-2">
                      {stockBajo && (
                        <span className="flex items-start gap-1.5 text-body-sm font-medium text-critical-700">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          <span>{alertaStockBajo()} · recarga a las 23:59</span>
                        </span>
                      )}
                      <Contadores
                        almacen={almacen.id}
                        nombre={almacen.nombre}
                        envios={envios[almacen.id]}
                        abierta={desplegada}
                        sobreFondo={seleccionado || stockBajo}
                        onElegir={(lista) => {
                          onResaltar(objeto);
                          elegirFoco({ tipo: 'envios', almacen: almacen.id, lista });
                        }}
                      />
                      {desplegada === null && proxima && (
                        <button
                          type="button"
                          onClick={() => elegirFoco({ tipo: 'envios', almacen: almacen.id, lista: 'porSalir' })}
                          title="Ver las unidades que salen en las próximas 4 h"
                          className="flex items-center gap-1.5 rounded-control text-left text-body-sm tabular-nums text-neutral-600 hover:text-neutral-900"
                        >
                          <Clock className="size-3 shrink-0 text-neutral-500" aria-hidden="true" />
                          <span>
                            Próxima salida <b className="font-semibold text-neutral-900">{formatearHora(proxima.salida)}</b> · {proxima.unidad} · {formatearRelativo(proxima.salida, datos.reloj)}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSeleccionar(objeto)}
                    aria-label={`Ver detalle del almacén ${almacen.nombre}`}
                    title="Ver detalle del almacén"
                    className={cn(
                      'flex w-7 max-sm:w-11 shrink-0 items-center justify-center text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900',
                      desplegada ? 'rounded-tr-control' : 'rounded-r-control',
                    )}
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {desplegada && (
                  <ListaDesplegada
                    almacen={almacen.id}
                    nombre={almacen.nombre}
                    lista={desplegada}
                    fracciones={envios[almacen.id][desplegada]}
                    resaltado={resaltado}
                    onResaltar={onResaltar}
                    onVerDetalle={() => onSeleccionar({ tipo: 'almacen', codigo: almacen.id, vista: desplegada })}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <PieLista>Clic: ver en el mapa · números: qué unidades son · › abre el detalle</PieLista>
    </div>
  );
};

// --- Envíos de un almacén (detalle) --------------------------------------------------------------

type Vista = ListaEnvios;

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
export const EnviosAlmacen: React.FC<{ almacen: IdAlmacen; vistaInicial?: ListaEnvios; onSeleccionar: (seleccion: SeleccionPanel) => void }> = ({
  almacen,
  vistaInicial = 'enCamino',
  onSeleccionar,
}) => {
  const datos = useDatosOperacion();
  const [vista, setVista] = useState<Vista>(vistaInicial);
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
