import React, { useMemo, useRef, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_HOLGURA, vaEnUnidades } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDesplazarAResaltado } from '../../hooks/useDesplazarAResaltado';
import { useListaEstable } from '../../hooks/useListaEstable';
import { cn } from '../../lib/clases';
import {
  fraccionesVigentes,
  listarPedidos,
  llegadaDePedido,
  pedidosConocidos,
  salidaDePedido,
  VENTANA_PANEL_HORAS,
  type FiltroPedidos,
  type OrdenPedidos,
  type SeleccionResaltable,
  type SentidoOrden,
} from '../../lib/envios';
import { formatearHora, formatearMomento } from '../../lib/formato';
import type { Coordenada } from '../../types/domain';
import type { Fraccion, PedidoOperacion, SeleccionPanel } from '../../types/operacion';
import { COLOR_HOLGURA } from '../pedidos/estilos';
import { PuntoHolgura } from '../pedidos/iconos';
import { CLASE_BUSCADOR, ChipFiltro, OrdenarPor, TituloGrupo } from '../ui';
import { PieLista, TituloSeccion } from './comunes';
import { FilaFraccion } from './FilaFraccion';
import { FiltrosPlegables } from './FiltrosPlegables';

// Pestaña "Pedidos" del panel (rúbrica 91.EvaSw E31): cada pedido con su destino, cantidad, unidades, ruta,
// horarios y holgura; si va fraccionado, una fila por fracción con su unidad, origen, salida y llegada (el
// "producto" de la rúbrica, F02). Filtros con ventanas de 4 h del reloj simulado (E32, E33).

const FILTROS_ESTADO: { valor: FiltroPedidos; etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'EN_CAMINO', etiqueta: 'En camino' },
  { valor: 'EN_ESPERA', etiqueta: 'En espera' },
  { valor: 'POR_ENTREGAR_4H', etiqueta: `Por entregar · ${VENTANA_PANEL_HORAS} h` },
  { valor: 'ENTREGADOS_4H', etiqueta: `Entregados · ${VENTANA_PANEL_HORAS} h` },
];

const FILTROS_HOLGURA: { valor: FiltroPedidos; etiqueta: string }[] = [
  { valor: 'CRITICOS', etiqueta: 'Urgentes' },
  { valor: 'AJUSTADOS', etiqueta: 'Justos' },
  { valor: 'HOLGADOS', etiqueta: 'A tiempo' },
];

const FILTROS = [...FILTROS_ESTADO, ...FILTROS_HOLGURA];

const ORDENES: { valor: OrdenPedidos; etiqueta: string }[] = [
  { valor: 'HORA_LIMITE', etiqueta: 'Entregar antes de' },
  { valor: 'LLEGADA', etiqueta: 'Llegada' },
  { valor: 'SALIDA', etiqueta: 'Salida' },
];

const VACIO: Record<FiltroPedidos, string> = {
  TODOS: 'No hay pedidos activos ni entregados en las últimas 4 h.',
  EN_CAMINO: 'Ningún pedido va en camino ahora.',
  EN_ESPERA: 'Ningún pedido espera unidad.',
  POR_ENTREGAR_4H: `Ningún pedido llega a su destino en las próximas ${VENTANA_PANEL_HORAS} h.`,
  ENTREGADOS_4H: `Ningún pedido se entregó en las últimas ${VENTANA_PANEL_HORAS} h.`,
  CRITICOS: 'Ningún pedido activo está urgente.',
  AJUSTADOS: 'Ningún pedido activo está justo de tiempo.',
  HOLGADOS: 'Ningún pedido activo está a tiempo.',
};

const nombreAlmacen = (id: Fraccion['origen']) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;

/** Segunda línea del pedido: estado, ruta (origen → unidad) y horarios, destacando el criterio activo. El límite lo dice la holgura y el detalle. */
const ResumenRuta: React.FC<{ pedido: PedidoOperacion; reloj: Date; orden: OrdenPedidos }> = ({ pedido: p, reloj, orden }) => {
  const vigentes = fraccionesVigentes(p);
  const claseOrden = (criterio: OrdenPedidos) => (orden === criterio ? 'font-medium text-neutral-900' : undefined);

  if (vigentes.length === 0) {
    if (p.estado === 'Entregado') {
      return <>{`Entregado ${p.entrega ? formatearHora(p.entrega) : ''}`.trim()}</>;
    }
    return (
      <>
        {p.estado} · Sin unidad ·{' '}
        <span className={claseOrden('HORA_LIMITE')}>antes de {formatearMomento(p.horaLimiteFecha, reloj)}</span>
      </>
    );
  }

  const salida = salidaDePedido(p);
  const llegada = llegadaDePedido(p);
  const verbo = p.estado === 'Entregado' ? 'entregado' : 'llega';
  const ruta =
    vigentes.length === 1
      ? `${nombreAlmacen(vigentes[0].origen)} → ${vigentes[0].unidad}`
      : vaEnUnidades(vigentes.length);
  const textoSalida = vigentes.length === 1 ? formatearHora(vigentes[0].salida) : salida ? formatearHora(salida) : '—';
  const textoLlegada =
    vigentes.length === 1
      ? llegada
        ? formatearHora(llegada)
        : '—'
      : `${formatearHora(new Date(Math.min(...vigentes.map((f) => f.llegada.getTime()))))}–${llegada ? formatearHora(llegada) : '—'}`;

  return (
    <>
      {p.estado} · {ruta} · <span className={claseOrden('SALIDA')}>sale {textoSalida}</span> ·{' '}
      <span className={claseOrden('LLEGADA')}>
        {verbo} {textoLlegada}
      </span>
    </>
  );
};

interface ListaPedidosProps {
  resaltado: SeleccionResaltable | null;
  onResaltar: (objeto: SeleccionResaltable) => void;
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  onCentrar: (punto: Coordenada) => void;
  /** Filtro con el que se abre la lista (desde un total del panel de estado). */
  filtroInicial?: FiltroPedidos;
  /** Panel angosto de Operación: filtros plegados y segundas líneas sin recortar. */
  compacta?: boolean;
}

export const ListaPedidos: React.FC<ListaPedidosProps> = ({ resaltado, onResaltar, onSeleccionar, onCentrar, filtroInicial = 'TODOS', compacta = false }) => {
  const datos = useDatosOperacion();
  const [filtro, setFiltro] = useState<FiltroPedidos>(filtroInicial);
  const [orden, setOrden] = useState<OrdenPedidos>('HORA_LIMITE');
  const [sentido, setSentido] = useState<SentidoOrden>('ASC');
  const [termino, setTermino] = useState('');
  const listaRef = useRef<HTMLUListElement>(null);

  const conocidos = useMemo(() => pedidosConocidos(datos), [datos]);
  // Cuántos pedidos tiene cada filtro: con ello los chips dicen lo que había en las píldoras de acceso rápido.
  const conteosPorFiltro = useMemo(
    () => Object.fromEntries(FILTROS.map(({ valor }) => [valor, listarPedidos(conocidos, valor, '', 'HORA_LIMITE', datos.reloj, 'ASC').length])) as Record<FiltroPedidos, number>,
    [conocidos, datos.reloj],
  );

  const pedidosOrdenados = useMemo(
    () => listarPedidos(conocidos, filtro, termino, orden, datos.reloj, sentido),
    [conocidos, filtro, termino, orden, datos.reloj, sentido],
  );
  const { items: pedidos, propsContenedor } = useListaEstable(pedidosOrdenados, (p) => p.codigo);
  const pedidoResaltado = resaltado?.tipo === 'pedido' ? resaltado.codigo : resaltado?.tipo === 'fraccion' ? resaltado.pedido : null;
  useDesplazarAResaltado(listaRef, pedidoResaltado ? `[data-pedido="${pedidoResaltado}"]` : null);

  const resaltarFraccion = (f: Fraccion, destino: Coordenada) => {
    onResaltar({ tipo: 'fraccion', codigo: f.codigo, pedido: f.pedido, unidad: f.unidad });
    onCentrar(destino);
  };

  const conteoDe = (valor: FiltroPedidos) => conteosPorFiltro[valor];

  const botonFiltro = ({ valor, etiqueta }: { valor: FiltroPedidos; etiqueta: string }) => (
    <ChipFiltro key={valor} seleccionado={filtro === valor} conteo={conteoDe(valor)} onClick={() => setFiltro(valor)}>
      {etiqueta}
    </ChipFiltro>
  );

  const chips = (
    <div className="flex flex-col gap-2" role="group" aria-label="Filtrar pedidos">
      <div className="flex flex-col gap-1">
        <TituloGrupo nivel={4}>Estado</TituloGrupo>
        <div className="flex flex-wrap gap-1">{FILTROS_ESTADO.map(botonFiltro)}</div>
      </div>
      <div className="flex flex-col gap-1">
        <TituloGrupo nivel={4}>Tiempo restante</TituloGrupo>
        <div className="flex flex-wrap gap-1">{FILTROS_HOLGURA.map(botonFiltro)}</div>
      </div>
    </div>
  );

  const ordenar = (
    <OrdenarPor
      id="orden-pedidos"
      valor={orden}
      opciones={ORDENES}
      onCambiar={setOrden}
      descendente={sentido === 'DESC'}
      onAlternarSentido={() => setSentido((s) => (s === 'ASC' ? 'DESC' : 'ASC'))}
    />
  );

  const hayFiltroOBusqueda = filtro !== 'TODOS' || termino.trim() !== '';
  const resumenConteo = hayFiltroOBusqueda ? `${pedidos.length} de ${conocidos.length}` : `${conocidos.length} en vista`;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="shrink-0 border-b border-neutral-200 bg-superficie px-3 pt-2.5 pb-2 flex flex-col gap-2">
        <TituloSeccion>{resumenConteo}</TituloSeccion>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 size-3.5 text-neutral-600" aria-hidden="true" />
          <input
            type="search"
            value={termino}
            onChange={(e) => setTermino(e.target.value)}
            placeholder="Buscar por pedido, cliente o unidad"
            aria-label="Buscar en la lista de pedidos"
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
        {compacta ? (
          <FiltrosPlegables
            activos={filtro === 'TODOS' ? [] : FILTROS.filter((f) => f.valor === filtro).map((f) => f.etiqueta)}
            onQuitar={() => setFiltro('TODOS')}
            junto={ordenar}
          >
            {chips}
          </FiltrosPlegables>
        ) : (
          <>
            {chips}
            {ordenar}
          </>
        )}
      </div>

      <section aria-label="Lista de pedidos" className="flex-1 min-h-0 overflow-y-auto px-3 py-1.5">
        {pedidos.length === 0 && (
          <p className="py-2 text-body-sm text-neutral-600">{termino.trim() ? 'Ningún pedido coincide con la búsqueda.' : VACIO[filtro]}</p>
        )}
        <ul ref={listaRef} {...propsContenedor} className="flex flex-col">
          {pedidos.map((p) => {
            const seleccionado = pedidoResaltado === p.codigo && resaltado?.tipo === 'pedido';
            const fracciones = p.fracciones;
            const objeto: SeleccionResaltable = { tipo: 'pedido', codigo: p.codigo };
            const buscando = termino.trim() !== '';
            return (
              <li key={p.codigo} data-pedido={p.codigo} aria-current={seleccionado ? 'true' : undefined} className="border-b border-neutral-100 last:border-b-0">
                <div className={`flex items-stretch rounded-control ${seleccionado ? 'bg-primary-50 ring-1 ring-primary-600' : ''}`}>
                  <button
                    type="button"
                    // Clic: resalta todas sus rutas (F03) y centra el destino. El detalle se abre con la flecha de la fila.
                    onClick={() => {
                      onResaltar(objeto);
                      onCentrar(p.destino);
                    }}
                    className="flex-1 min-w-0 py-1.5 px-1 flex flex-col gap-px text-left text-body-sm hover:bg-neutral-50 rounded-control"
                  >
                    <span className="flex items-center gap-2 w-full">
                      <PuntoHolgura nivel={p.nivel} />
                      <span className="sr-only">{NOMBRE_HOLGURA[p.nivel]}</span>
                      <span className="tabular-nums font-semibold text-neutral-900">{p.codigo}</span>
                      <span className="tabular-nums text-neutral-600 truncate">
                        → ({p.destino.x},{p.destino.y}) · {p.cantidad} paq.
                      </span>
                      <span
                        className={cn(
                          'ml-auto whitespace-nowrap tabular-nums',
                          p.estado === 'Entregado' ? 'font-medium text-neutral-600' : cn('font-semibold', COLOR_HOLGURA[p.nivel]),
                        )}
                      >
                        {p.estado === 'Entregado' ? 'Entregado' : p.holgura}
                      </span>
                    </span>
                    <span className={`pl-3.5 text-body-sm text-neutral-600 tabular-nums ${compacta ? '' : 'truncate'}`}>
                      <ResumenRuta pedido={p} reloj={datos.reloj} orden={orden} />
                    </span>
                    {buscando && p.cliente && (
                      <span className="pl-3.5 text-body-sm text-neutral-600 truncate">
                        Cliente: <span className="text-neutral-900">{p.cliente}</span>
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSeleccionar(objeto)}
                    aria-label={`Ver detalle del pedido ${p.codigo}`}
                    title="Ver detalle del pedido"
                    className="flex w-7 max-sm:w-11 shrink-0 items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {fracciones.length > 1 && (
                  <ul aria-label={`Fracciones del pedido ${p.codigo}`} className="pl-3.5 pb-1 flex flex-col">
                    {fracciones.map((f) => (
                      <FilaFraccion
                        key={f.codigo}
                        fraccion={f}
                        total={fracciones.length}
                        contexto="ruta"
                        completa={compacta}
                        ahora={datos.reloj}
                        resaltada={resaltado?.tipo === 'fraccion' && resaltado.codigo === f.codigo}
                        onElegir={(fraccion) => resaltarFraccion(fraccion, p.destino)}
                      />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <PieLista />
    </div>
  );
};
