import React, { useMemo, useRef, useState } from 'react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_HOLGURA, vaEnUnidades } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDesplazarAResaltado } from '../../hooks/useDesplazarAResaltado';
import { useListaEstable } from '../../hooks/useListaEstable';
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
} from '../../lib/envios';
import { formatearHora, formatearMomento } from '../../lib/formato';
import type { Coordenada } from '../../types/domain';
import type { Fraccion, PedidoOperacion, SeleccionPanel } from '../../types/operacion';
import { PuntoHolgura } from '../pedidos/iconos';
import { TituloSeccion } from './comunes';
import { FilaFraccion } from './FilaFraccion';
import { FiltrosPlegables } from './FiltrosPlegables';

// Pestaña "Pedidos" del panel (rúbrica 91.EvaSw E31): cada pedido con su destino, cantidad, unidades, ruta y
// horarios; si va fraccionado, una fila por fracción con su unidad, origen, salida y llegada (el "producto"
// de la rúbrica, F02). Filtros con ventanas de 4 h del reloj simulado (E32, E33).

const FILTROS: { valor: FiltroPedidos; etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'EN_CAMINO', etiqueta: 'En camino' },
  { valor: 'EN_ESPERA', etiqueta: 'En espera' },
  { valor: 'POR_ENTREGAR_4H', etiqueta: `Por entregar · ${VENTANA_PANEL_HORAS} h` },
  { valor: 'ENTREGADOS_4H', etiqueta: `Entregados · ${VENTANA_PANEL_HORAS} h` },
  { valor: 'CRITICOS', etiqueta: 'Críticos' },
  { valor: 'AJUSTADOS', etiqueta: 'Ajustados' },
  { valor: 'HOLGADOS', etiqueta: 'Holgados' },
];

const ORDENES: { valor: OrdenPedidos; etiqueta: string }[] = [
  { valor: 'HORA_LIMITE', etiqueta: 'Hora límite' },
  { valor: 'LLEGADA', etiqueta: 'Llegada' },
  { valor: 'SALIDA', etiqueta: 'Salida' },
];

const VACIO: Record<FiltroPedidos, string> = {
  TODOS: 'No hay pedidos activos ni entregados en las últimas 4 h.',
  EN_CAMINO: 'Ningún pedido va en camino ahora.',
  EN_ESPERA: 'Ningún pedido espera unidad.',
  POR_ENTREGAR_4H: `Ningún pedido llega a su destino en las próximas ${VENTANA_PANEL_HORAS} h.`,
  ENTREGADOS_4H: `Ningún pedido se entregó en las últimas ${VENTANA_PANEL_HORAS} h.`,
  CRITICOS: 'Ningún pedido activo está en estado crítico.',
  AJUSTADOS: 'Ningún pedido activo está ajustado.',
  HOLGADOS: 'Ningún pedido activo está holgado.',
};

const nombreAlmacen = (id: Fraccion['origen']) => ALMACENES.find((a) => a.id === id)?.nombre ?? id;

/** Segunda línea del pedido: ruta (origen → unidad) y horarios, o en qué espera. */
function resumenRuta(p: PedidoOperacion, reloj: Date): string {
  const vigentes = fraccionesVigentes(p);
  if (vigentes.length === 0) return p.estado === 'Entregado' ? `entregado ${p.entrega ? formatearHora(p.entrega) : ''}`.trim() : `Sin unidad · límite ${formatearMomento(p.horaLimiteFecha, reloj)}`;
  const salida = salidaDePedido(p);
  const llegada = llegadaDePedido(p);
  const verbo = p.estado === 'Entregado' ? 'entregado' : 'llega';
  if (vigentes.length === 1) {
    const f = vigentes[0];
    return `${nombreAlmacen(f.origen)} → ${f.unidad} · sale ${formatearHora(f.salida)} · ${verbo} ${llegada ? formatearHora(llegada) : '—'}`;
  }
  const primera = Math.min(...vigentes.map((f) => f.llegada.getTime()));
  return `${vaEnUnidades(vigentes.length)} · sale ${salida ? formatearHora(salida) : '—'} · ${verbo} ${formatearHora(new Date(primera))}–${
    llegada ? formatearHora(llegada) : '—'
  }`;
}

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
  const [termino, setTermino] = useState('');
  const listaRef = useRef<HTMLUListElement>(null);
  const pedidosOrdenados = useMemo(() => listarPedidos(pedidosConocidos(datos), filtro, termino, orden, datos.reloj), [datos, filtro, termino, orden]);
  const { items: pedidos, propsContenedor } = useListaEstable(pedidosOrdenados, (p) => p.codigo);
  const pedidoResaltado = resaltado?.tipo === 'pedido' ? resaltado.codigo : resaltado?.tipo === 'fraccion' ? resaltado.pedido : null;
  useDesplazarAResaltado(listaRef, pedidoResaltado ? `[data-pedido="${pedidoResaltado}"]` : null);

  const resaltarFraccion = (f: Fraccion, destino: Coordenada) => {
    onResaltar({ tipo: 'fraccion', codigo: f.codigo, pedido: f.pedido, unidad: f.unidad });
    onCentrar(destino);
  };

  const chips = (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar pedidos">
      {FILTROS.map(({ valor, etiqueta }) => (
        <button
          key={valor}
          type="button"
          aria-pressed={filtro === valor}
          onClick={() => setFiltro(valor)}
          className={`px-2 py-1 rounded text-body-sm font-sans ${
            filtro === valor ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie border border-neutral-200 text-neutral-600 hover:border-neutral-300'
          }`}
        >
          {etiqueta}
        </button>
      ))}
    </div>
  );
  const ordenar = (
    <label className="flex items-center gap-1.5 text-body-sm text-neutral-600">
      Ordenar por
      <select
        value={orden}
        onChange={(e) => setOrden(e.target.value as OrdenPedidos)}
        className="h-6 px-1 rounded-control border border-neutral-300 text-body-sm text-neutral-900 bg-superficie"
      >
        {ORDENES.map(({ valor, etiqueta }) => (
          <option key={valor} value={valor}>
            {etiqueta}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <section aria-label="Lista de pedidos" className="px-3 pt-2.5 pb-1.5 flex flex-col gap-1.5">
        <TituloSeccion derecha={`${pedidos.length}`}>Pedidos</TituloSeccion>
        <input
          type="search"
          value={termino}
          onChange={(e) => setTermino(e.target.value)}
          placeholder="Buscar por pedido, cliente o unidad"
          aria-label="Buscar en la lista de pedidos"
          className="h-7 px-2 rounded-control border border-neutral-300 text-body-sm focus:outline-none focus:ring-1 focus:ring-primary-600"
        />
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
        {pedidos.length === 0 && <p className="text-body-sm text-neutral-600">{termino.trim() ? 'Ningún pedido coincide con la búsqueda.' : VACIO[filtro]}</p>}
        <ul ref={listaRef} {...propsContenedor} className="flex flex-col">
          {pedidos.map((p) => {
            const seleccionado = pedidoResaltado === p.codigo && resaltado?.tipo === 'pedido';
            const fracciones = p.fracciones;
            const objeto: SeleccionResaltable = { tipo: 'pedido', codigo: p.codigo };
            return (
              <li key={p.codigo} data-pedido={p.codigo} aria-current={seleccionado ? 'true' : undefined} className="border-b border-neutral-100 last:border-b-0">
                <div className={`flex items-stretch rounded ${seleccionado ? 'bg-primary-50 ring-1 ring-primary-600' : ''}`}>
                  <button
                    type="button"
                    // Primer clic: resalta todas sus rutas (F03) y centra el destino; con el pedido ya marcado, abre su detalle.
                    onClick={() => {
                      if (seleccionado) onSeleccionar(objeto);
                      else {
                        onResaltar(objeto);
                        onCentrar(p.destino);
                      }
                    }}
                    className="flex-1 min-w-0 py-1.5 px-1 flex flex-col gap-px text-left text-body-sm hover:bg-neutral-50 rounded"
                  >
                    <span className="flex items-center gap-2 w-full">
                      <PuntoHolgura nivel={p.nivel} />
                      <span className="sr-only">{NOMBRE_HOLGURA[p.nivel]}</span>
                      <span className="tabular-nums font-semibold text-neutral-900">{p.codigo}</span>
                      <span className="tabular-nums text-neutral-600 truncate">
                        → ({p.destino.x},{p.destino.y}) · {p.cantidad} paq.
                      </span>
                      <span className="ml-auto text-neutral-600 whitespace-nowrap">{p.estado}</span>
                    </span>
                    <span className={`pl-3.5 text-body-sm text-neutral-600 tabular-nums ${compacta ? '' : 'truncate'}`}>{resumenRuta(p, datos.reloj)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSeleccionar(objeto)}
                    aria-label={`Ver detalle del pedido ${p.codigo}`}
                    className="w-6 max-sm:w-11 shrink-0 text-neutral-600 hover:text-neutral-900"
                  >
                    ›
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
        <p className="text-body-sm text-neutral-600">
          Un clic resalta en el mapa las rutas del pedido; en un pedido fraccionado, cada fracción resalta solo la ruta de su unidad. Otro clic, o ›,
          abre el detalle.
        </p>
      </section>
    </div>
  );
};
