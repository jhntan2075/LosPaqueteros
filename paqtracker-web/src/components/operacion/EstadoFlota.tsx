import React, { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronRight, X } from 'lucide-react';
import { UNIDADES, type TipoUnidad } from '../../config/dominio';
import { ESTADO_UNIDAD, NOMBRE_CARGA, RANGO_OCUPACION, SITUACION_UNIDAD } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useDesplazarAResaltado } from '../../hooks/useDesplazarAResaltado';
import { useListaEstable } from '../../hooks/useListaEstable';
import { cn } from '../../lib/clases';
import type { SeleccionResaltable } from '../../lib/envios';
import { capitalizar, formatearDuracion, formatearHora, formatearKm, formatearMomento } from '../../lib/formato';
import {
  CRITERIOS_ORDEN,
  RANGOS_KM,
  coincideUnidad,
  dentroDe,
  enRangosKm,
  kmAlDestino,
  kmDesdeOrigen,
  minutosDesdeSalida,
  minutosParaLlegar,
  ordenarUnidades,
  type CriterioOrden,
  type IdRangoKm,
  type MagnitudBusqueda,
  type ReferenciaTiempo,
  type Sentido,
} from '../../lib/listaUnidades';
import { estadoFlota, ocupacionFlota } from '../../lib/operacion';
import { FONDO_SEMAFORO, NIVELES_CARGA, TEXTO_SEMAFORO, nivelDeOcupacion } from '../../lib/semaforo';
import type { Coordenada } from '../../types/domain';
import type { EstadoUnidad, SeleccionPanel, UnidadOperacion } from '../../types/operacion';
import { iconoDeCarga, iconoDeUnidad } from '../map/iconosVehiculo';
import { MarcaSemaforo } from '../map/simbolos';
import { FilaConBarra, TituloSeccion } from './comunes';
import { FiltrosPlegables } from './FiltrosPlegables';

// OP-07 · Estado de la flota (Figma 1:5813). Implementado sobre la captura del frame: el contexto de
// diseño no estuvo disponible (límite de llamadas de Figma), así que medidas y espaciados son aproximados.

const ETIQUETA: Record<TipoUnidad, string> = { AUTO: 'Auto', MOTO: 'Moto', BICICLETA: 'Bici' };

const unidades = (n: number) => `${n} ${n === 1 ? 'unidad' : 'unidades'}`;

type FiltroUnidad = 'TODAS' | EstadoUnidad;
const FILTROS_UNIDAD: { valor: FiltroUnidad; etiqueta: string }[] = [
  { valor: 'TODAS', etiqueta: 'Todas' },
  { valor: 'EN_RUTA', etiqueta: 'En ruta' },
  { valor: 'DISPONIBLE', etiqueta: 'Disponibles' },
  { valor: 'EN_REFRIGERIO', etiqueta: 'En refrigerio' },
  { valor: 'FUERA_DE_TURNO', etiqueta: 'Fuera de turno' },
  { valor: 'AVERIADA', etiqueta: 'Averiadas' },
  { valor: 'EN_MANTENIMIENTO', etiqueta: 'En mantenimiento' },
];

/** Sentido con que arranca cada criterio: lo más útil primero (más ocupadas, salidas y llegadas más próximas). */
const SENTIDO_NATURAL: Record<CriterioOrden, Sentido> = {
  CODIGO: 'ASC',
  OCUPACION: 'DESC',
  SALIDA: 'ASC',
  LLEGADA: 'ASC',
  KM_POR_RECORRER: 'ASC',
  KM_RECORRIDOS: 'DESC',
};

const CLASE_ESTADO: Record<EstadoUnidad, string> = {
  EN_RUTA: 'font-medium text-primary-700',
  DISPONIBLE: 'text-neutral-600',
  EN_REFRIGERIO: 'rounded border border-neutral-200 bg-neutral-100 px-1.5 py-px text-neutral-700',
  FUERA_DE_TURNO: 'text-neutral-600',
  AVERIADA: 'rounded border border-critical-600/30 bg-critical-50 px-1.5 py-px font-medium text-critical-700',
  EN_MANTENIMIENTO: 'rounded border border-warn-500/30 bg-warn-50 px-1.5 py-px font-medium text-warn-700',
};

const detalleSinTramo = (u: UnidadOperacion, reloj: Date): string => {
  if (u.estado === 'AVERIADA') {
    return u.averia ? `Avería tipo ${u.averia.tipo} · vuelve ${formatearMomento(u.averia.vuelve, reloj)}` : 'Detenida por avería';
  }
  if (u.estado === 'EN_MANTENIMIENTO') return 'Mantenimiento preventivo · vuelve mañana';
  if (u.estado === 'EN_REFRIGERIO') return 'En descanso de refrigerio';
  if (u.estado === 'FUERA_DE_TURNO') return 'Fuera de turno';
  return 'Disponible en almacén · sin tramo en curso';
};

// El filtro por rangos de km (E11) es permanente: se recuerda al cerrar el panel y al recargar, en este
// navegador. Si el almacenamiento no está disponible, dura mientras la página siga abierta.
const CLAVE_RANGOS_KM = 'paqtracker.flota.rangosKm';
let rangosKmEnMemoria: IdRangoKm[] = [];
const leerRangosKm = (): Set<IdRangoKm> => {
  try {
    const guardado = localStorage.getItem(CLAVE_RANGOS_KM);
    if (guardado === null) return new Set();
    const ids = JSON.parse(guardado) as string[];
    return new Set(RANGOS_KM.map((r) => r.id).filter((id) => ids.includes(id)));
  } catch {
    // Sin almacenamiento: se usa la copia en memoria.
    return new Set(rangosKmEnMemoria);
  }
};
const guardarRangosKm = (rangos: Set<IdRangoKm>) => {
  rangosKmEnMemoria = [...rangos];
  try {
    localStorage.setItem(CLAVE_RANGOS_KM, JSON.stringify(rangosKmEnMemoria));
  } catch {
    // Sin almacenamiento: queda la copia en memoria.
  }
};

const Leyenda: React.FC<{ color: string; etiqueta: string; valor: number }> = ({ color, etiqueta, valor }) => (
  <span className="flex items-center gap-1.5 text-body-sm whitespace-nowrap">
    <span className={`size-2 rounded-sm ${color}`} />
    <span className="font-sans text-neutral-600">{etiqueta}</span>
    <span className="tabular-nums font-medium text-neutral-900">{valor}</span>
  </span>
);

/** Pestaña "Flota" del panel lateral del mapa (Operación y corrida de simulación). */
interface EstadoFlotaProps {
  onSeleccionar: (seleccion: SeleccionPanel) => void;
  /** Objeto resaltado en el mapa; si es una unidad, su fila se marca y se lleva a la vista (F01). */
  resaltado?: SeleccionResaltable | null;
  /** Clic en una fila: la marca en la lista y en el mapa. Sin valor, la fila abre el detalle (como antes). */
  onResaltar?: (objeto: SeleccionResaltable) => void;
  onCentrar?: (punto: Coordenada) => void;
  /** false: sin el bloque "Estado de la flota" (Operación ya muestra esos totales en el panel de estado). */
  conResumen?: boolean;
  /** Estado con el que se abre la lista (desde un total del panel de estado). */
  filtroInicial?: EstadoUnidad;
  /** Panel angosto de Operación: filtros plegados, resumen compacto y barra de trabajo fija al hacer scroll. */
  compacta?: boolean;
}

export const EstadoFlota: React.FC<EstadoFlotaProps> = ({
  onSeleccionar,
  resaltado = null,
  onResaltar,
  onCentrar,
  conResumen = true,
  filtroInicial,
  compacta = false,
}) => {
  const datos = useDatosOperacion();
  const listaRef = useRef<HTMLUListElement>(null);
  const unidadResaltada = resaltado?.tipo === 'vehiculo' ? resaltado.codigo : null;
  useDesplazarAResaltado(listaRef, unidadResaltada ? `[data-fila-unidad="${unidadResaltada}"]` : null);
  const { reloj } = datos;
  const flota = estadoFlota(datos);
  const cargaGlobal = ocupacionFlota(datos.flota);
  const pctCargaGlobal = cargaGlobal.fraccion === null ? null : Math.round(cargaGlobal.fraccion * 100);
  const utilizacion = flota.total === 0 ? 0 : Math.round((flota.enRuta / flota.total) * 100);
  // Cada unidad cae en un solo segmento; los que valen 0 no se dibujan ni aparecen en la leyenda.
  const segmentos = [
    { clave: 'ruta', etiqueta: 'en ruta', valor: flota.enRuta, color: 'bg-primary-600' },
    { clave: 'refr', etiqueta: 'en refrigerio', valor: flota.enRefrigerio.length, color: 'bg-primary-600/40' },
    { clave: 'disp', etiqueta: 'disponibles', valor: flota.disponibles, color: 'bg-neutral-300' },
    { clave: 'turno', etiqueta: 'fuera de turno', valor: flota.fueraDeTurno, color: 'bg-neutral-200' },
    { clave: 'aver', etiqueta: 'averiadas', valor: flota.averiadas.length, color: 'bg-critical-600' },
    { clave: 'mant', etiqueta: 'en mantenimiento', valor: flota.enMantenimiento.length, color: 'bg-warn-500' },
  ];
  const visibles = segmentos.filter((s) => s.valor > 0 || s.clave === 'ruta' || s.clave === 'disp');

  type ObjetivoAtencion = 'AVERIADA' | 'LLENAS' | 'EN_REFRIGERIO' | 'EN_MANTENIMIENTO';
  const atencion = [
    // En Operación las averías ya se listan en Estado.
    !compacta && flota.averiadas.length > 0 && {
      color: 'rojo' as const,
      titulo: `${unidades(flota.averiadas.length)} ${flota.averiadas.length === 1 ? 'averiada' : 'averiadas'}`,
      detalle: flota.averiadas
        .map((u) => `${capitalizar(UNIDADES[u.tipo].nombre)} ${u.codigo}${u.averia ? ` (tipo ${u.averia.tipo}, vuelve ${formatearMomento(u.averia.vuelve, reloj)})` : ''}`)
        .join(' · '),
      objetivo: 'AVERIADA' as ObjetivoAtencion,
    },
    flota.llenas.length > 0 && {
      color: 'ambar' as const,
      titulo: `${unidades(flota.llenas.length)} al 100 % de carga`,
      detalle: `${flota.llenas.map((u) => u.codigo).join(' ')} · no admiten reasignación`,
      objetivo: 'LLENAS' as ObjetivoAtencion,
    },
    flota.enRefrigerio.length > 0 && {
      // Estado normal del turno: no pide atención, así que no va en naranja.
      color: 'gris' as const,
      titulo: `${unidades(flota.enRefrigerio.length)} en refrigerio`,
      detalle: flota.enRefrigerio.map((u) => `${capitalizar(UNIDADES[u.tipo].nombre)} ${u.codigo}`).join(' · '),
      objetivo: 'EN_REFRIGERIO' as ObjetivoAtencion,
    },
    flota.enMantenimiento.length > 0 && {
      color: 'ambar' as const,
      titulo: `${unidades(flota.enMantenimiento.length)} en mantenimiento preventivo`,
      detalle: `${flota.enMantenimiento.map((u) => `${capitalizar(UNIDADES[u.tipo].nombre)} ${u.codigo}`).join(' · ')} · vuelven mañana`,
      objetivo: 'EN_MANTENIMIENTO' as ObjetivoAtencion,
    },
  ].filter(Boolean) as { color: 'rojo' | 'ambar' | 'gris'; titulo: string; detalle: string; objetivo: ObjetivoAtencion }[];

  const [filtro, setFiltro] = useState<FiltroUnidad>(filtroInicial ?? 'TODAS');
  const [soloLlenas, setSoloLlenas] = useState(false);
  const [termino, setTermino] = useState('');
  // Abierta desde un total, la lista filtrada queda a la vista aunque haya bloques antes.
  const refUnidades = useRef<HTMLElement>(null);
  useEffect(() => {
    if (filtroInicial) refUnidades.current?.scrollIntoView?.({ block: 'start' });
  }, [filtroInicial]);
  const [orden, setOrden] = useState<CriterioOrden>('CODIGO');
  const [sentido, setSentido] = useState<Sentido>('ASC');
  const [minutos, setMinutos] = useState('');
  const [referencia, setReferencia] = useState<ReferenciaTiempo>('LLEGADA');
  const [magnitud, setMagnitud] = useState<MagnitudBusqueda>('MIN');
  const [rangosKm, setRangosKm] = useState<Set<IdRangoKm>>(leerRangosKm);
  const cambiarRangosKm = (rangos: Set<IdRangoKm>) => {
    setRangosKm(rangos);
    guardarRangosKm(rangos);
  };
  const alternarRangoKm = (id: IdRangoKm) => {
    const siguientes = new Set(rangosKm);
    if (siguientes.has(id)) siguientes.delete(id);
    else siguientes.add(id);
    cambiarRangosKm(siguientes);
  };
  const elegirFiltro = (valor: FiltroUnidad) => {
    setSoloLlenas(false);
    setFiltro(valor);
  };
  const alternarFiltroRapido = (valor: EstadoUnidad) => {
    setSoloLlenas(false);
    setFiltro((actual) => (actual === valor ? 'TODAS' : valor));
  };
  const alternarLlenas = () => {
    setFiltro('TODAS');
    setSoloLlenas((activo) => !activo);
  };
  const elegirAtencion = (objetivo: ObjetivoAtencion) => {
    if (objetivo === 'LLENAS') alternarLlenas();
    else alternarFiltroRapido(objetivo);
    refUnidades.current?.scrollIntoView?.({ block: 'start' });
  };

  const limite = minutos.trim() === '' || Number.isNaN(Number(minutos)) ? null : Number(minutos);
  const porEstado = soloLlenas
    ? datos.flota.filter((u) => u.estado === 'EN_RUTA' && u.carga >= u.capacidad)
    : filtro === 'TODAS'
      ? datos.flota
      : datos.flota.filter((u) => u.estado === filtro);
  const porTexto = termino.trim() === '' ? porEstado : porEstado.filter((u) => coincideUnidad(u, termino));
  // Filtro permanente por rangos de km (E11) y, sobre su resultado, la búsqueda por minutos o km (E06–E09).
  const porRango = porTexto.filter((u) => enRangosKm(u, rangosKm));
  const buscadas = limite === null ? porRango : porRango.filter((u) => dentroDe(u, limite, magnitud, referencia, reloj));
  const { items: unidadesFiltradas, propsContenedor } = useListaEstable(ordenarUnidades(buscadas, orden, sentido), (u) => u.codigo);
  const cambiarOrden = (criterio: CriterioOrden) => {
    setOrden(criterio);
    setSentido(SENTIDO_NATURAL[criterio]);
  };

  const filtrosActivos = [
    ...(filtro === 'TODAS' ? [] : FILTROS_UNIDAD.filter((f) => f.valor === filtro).map((f) => f.etiqueta)),
    ...(soloLlenas ? ['Al 100 % de carga'] : []),
    ...(limite === null ? [] : [`≤ ${limite} ${magnitud === 'KM' ? 'km' : 'min'} ${referencia === 'LLEGADA' ? 'al destino' : 'desde el origen'}`]),
    // En el panel compacto los rangos de km están a la vista, con su propio estado marcado.
    ...(compacta ? [] : RANGOS_KM.filter((r) => rangosKm.has(r.id)).map((r) => r.etiqueta)),
  ];
  const quitarFiltros = () => {
    setFiltro('TODAS');
    setSoloLlenas(false);
    setMinutos('');
    if (!compacta) cambiarRangosKm(new Set());
  };

  const ordenar = (
    <div className="flex items-center gap-1">
      <label htmlFor="orden-unidades" className="sr-only">
        Ordenar por
      </label>
      <span aria-hidden="true" className="font-sans text-body-sm text-neutral-600 whitespace-nowrap">
        Ordenar
      </span>
      <select
        id="orden-unidades"
        value={orden}
        onChange={(e) => cambiarOrden(e.target.value as CriterioOrden)}
        className="h-7 px-1.5 rounded-control border border-neutral-300 bg-superficie text-body-sm text-neutral-900 focus:border-primary-600 focus:outline-none"
      >
        {CRITERIOS_ORDEN.map(({ valor, etiqueta }) => (
          <option key={valor} value={valor}>
            {etiqueta}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => setSentido(sentido === 'ASC' ? 'DESC' : 'ASC')}
        aria-label={sentido === 'ASC' ? 'Orden ascendente; cambiar a descendente' : 'Orden descendente; cambiar a ascendente'}
        title={sentido === 'ASC' ? 'Menor a mayor (cambiar)' : 'Mayor a menor (cambiar)'}
        className="flex h-7 w-7 items-center justify-center rounded-control border border-neutral-300 bg-superficie text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900"
      >
        {sentido === 'ASC' ? <ArrowUpNarrowWide className="size-3.5" aria-hidden="true" /> : <ArrowDownWideNarrow className="size-3.5" aria-hidden="true" />}
      </button>
    </div>
  );

  const busquedaDeUnidades = (
    <fieldset className="flex flex-col gap-1.5 rounded-control border border-neutral-200 bg-neutral-50/70 p-2 text-body-sm">
      <legend className="sr-only">Buscar por tiempo o distancia del tramo en curso</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        <label htmlFor="minutos-unidades" className="font-sans text-neutral-600 whitespace-nowrap">
          Tramo ≤
        </label>
        <input
          id="minutos-unidades"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder={magnitud === 'KM' ? 'km' : 'min'}
          value={minutos}
          onChange={(e) => setMinutos(e.target.value)}
          step={magnitud === 'KM' ? 'any' : 1}
          aria-label={magnitud === 'KM' ? 'Kilómetros como máximo' : 'Minutos como máximo'}
          className="h-7 w-16 px-1.5 rounded-control border border-neutral-300 bg-superficie tabular-nums text-body-sm text-neutral-900 focus:border-primary-600 focus:outline-none"
        />
        <div role="radiogroup" aria-label="Magnitud de la búsqueda" className="flex rounded-control border border-neutral-300 bg-superficie overflow-hidden">
          {(
            [
              ['MIN', 'min'],
              ['KM', 'km'],
            ] as const
          ).map(([valor, etiqueta]) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={magnitud === valor}
              aria-label={valor === 'MIN' ? 'Minutos' : 'Kilómetros'}
              onClick={() => setMagnitud(valor)}
              className={`h-6 px-2 text-body-sm font-sans ${
                magnitud === valor ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
        {limite !== null && (
          <button type="button" onClick={() => setMinutos('')} className="ml-auto text-body-sm text-primary-700 hover:underline">
            Quitar
          </button>
        )}
      </div>
      <div role="radiogroup" aria-label="Referencia de tiempo" className="grid grid-cols-2 rounded-control border border-neutral-300 bg-superficie overflow-hidden">
        {(
          [
            ['LLEGADA', 'Llegada al destino'],
            ['SALIDA', 'Salida del origen'],
          ] as const
        ).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={referencia === valor}
            onClick={() => setReferencia(valor)}
            className={`h-7 px-2 text-body-sm font-sans truncate ${
              referencia === valor ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie text-neutral-600 hover:bg-neutral-50'
            }`}
          >
            {etiqueta}
          </button>
        ))}
      </div>
    </fieldset>
  );

  const rangosDeDistancia = (
    <div className="flex flex-wrap items-center gap-1 text-body-sm" role="group" aria-label="Distancia al destino">
      <span className="font-sans text-neutral-600 mr-0.5">Al destino:</span>
      {RANGOS_KM.map(({ id, etiqueta }) => (
        <button
          key={id}
          type="button"
          aria-pressed={rangosKm.has(id)}
          onClick={() => alternarRangoKm(id)}
          className={`px-2 py-0.5 rounded-control text-body-sm font-sans tabular-nums ${
            rangosKm.has(id) ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie border border-neutral-200 text-neutral-600 hover:border-neutral-300'
          }`}
        >
          {etiqueta}
        </button>
      ))}
      {rangosKm.size > 0 && (
        <button type="button" onClick={() => cambiarRangosKm(new Set())} className="text-body-sm text-primary-700 hover:underline">
          Todas las distancias
        </button>
      )}
    </div>
  );

  const estadosDeUnidades = (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Filtrar unidades">
      {FILTROS_UNIDAD.map(({ valor, etiqueta }) => (
        <button
          key={valor}
          type="button"
          aria-pressed={!soloLlenas && filtro === valor}
          onClick={() => elegirFiltro(valor)}
          className={`px-2 py-1 rounded-control text-body-sm font-sans ${
            !soloLlenas && filtro === valor ? 'bg-primary-100 text-primary-700 font-medium' : 'bg-superficie border border-neutral-200 text-neutral-600 hover:border-neutral-300'
          }`}
        >
          {etiqueta}
        </button>
      ))}
    </div>
  );

  const hayAccesosRapidos =
    compacta &&
    (flota.enRuta > 0 || flota.disponibles > 0 || flota.llenas.length > 0 || flota.enRefrigerio.length > 0 || flota.enMantenimiento.length > 0);

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Resumen */}
        {conResumen && (
          <section className="px-3 pt-3.5 pb-3 border-b border-neutral-200 flex flex-col gap-2.5">
            <TituloSeccion derecha={`${utilizacion} % en ruta`}>
              Estado de la flota · {flota.total} unidades
            </TituloSeccion>
            <div
              className="flex gap-0.5 h-3 w-full"
              role="img"
              aria-label={visibles.map((s) => `${s.valor} ${s.etiqueta}`).join(', ')}
            >
              {visibles.map((s) => (
                <span key={s.clave} className={`${s.color} rounded-sm`} style={{ flexGrow: s.valor, flexBasis: 0 }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {visibles.map((s) => (
                <Leyenda key={s.clave} color={s.color} etiqueta={s.etiqueta} valor={s.valor} />
              ))}
            </div>
          </section>
        )}

        {/* Por tipo de unidad */}
        <section className="px-3 pt-2.5 pb-2.5 border-b border-neutral-200 flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <TituloSeccion derecha={compacta ? `${flota.enRuta} de ${flota.total} en ruta (${utilizacion} %)` : 'en ruta · carga a bordo'}>
              Por tipo de unidad
            </TituloSeccion>
            {compacta && pctCargaGlobal !== null && (
              <p className="text-body-sm tabular-nums text-neutral-600">
                Carga a bordo total: <span className="font-medium text-neutral-900">{pctCargaGlobal} %</span> ({cargaGlobal.cantidad}/{cargaGlobal.capacidad} paq.)
              </p>
            )}
          </div>
          {flota.porTipo.map(({ tipo, enRuta, total, carga, capacidad, cargaABordo }) => {
            // La barra y el porcentaje miden lo mismo: la carga a bordo, con el semáforo de carga.
            const nivel = cargaABordo === null ? null : nivelDeOcupacion(carga, capacidad);
            return (
              <div key={tipo} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2 text-body-sm">
                  <img src={iconoDeCarga(tipo, carga, capacidad).href} alt="" className="block -my-1" />
                  <span className="font-sans font-semibold text-neutral-900">{ETIQUETA[tipo]}</span>
                  <span className="tabular-nums text-neutral-600">
                    {enRuta} / {total} en ruta
                  </span>
                  <span
                    className={`ml-auto tabular-nums ${nivel ? TEXTO_SEMAFORO[nivel] : 'text-neutral-600'}`}
                    title="Paquetes sin entregar sobre la capacidad de las unidades fuera del almacén. Baja a medida que entregan."
                  >
                    {cargaABordo === null ? 'sin unidades fuera' : `carga ${carga}/${capacidad} · ${Math.round(cargaABordo * 100)} %`}
                  </span>
                </div>
                <div
                  className="h-2 bg-neutral-200 rounded-full overflow-hidden"
                  role="meter"
                  aria-label={`Carga a bordo de ${ETIQUETA[tipo].toLowerCase()}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={cargaABordo === null ? 0 : Math.round(cargaABordo * 100)}
                >
                  {nivel && (
                    <div className={`h-full rounded-full ${FONDO_SEMAFORO[nivel]}`} style={{ width: `${Math.min(100, (cargaABordo ?? 0) * 100)}%` }} />
                  )}
                </div>
              </div>
            );
          })}
          <p className="text-body-sm text-neutral-600">
            Carga: {NIVELES_CARGA.map((n) => `${NOMBRE_CARGA[n].toLowerCase()} ${RANGO_OCUPACION[n]}`).join(' · ')}
          </p>
          {hayAccesosRapidos && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5" role="group" aria-label="Accesos rápidos de flota">
              {flota.enRuta > 0 && (
                <button
                  type="button"
                  aria-pressed={!soloLlenas && filtro === 'EN_RUTA'}
                  onClick={() => alternarFiltroRapido('EN_RUTA')}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-body-sm tabular-nums transition',
                    !soloLlenas && filtro === 'EN_RUTA'
                      ? 'border-primary-600 bg-primary-50 font-medium text-primary-700'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300',
                  )}
                >
                  {flota.enRuta} en ruta
                </button>
              )}
              {flota.disponibles > 0 && (
                <button
                  type="button"
                  aria-pressed={!soloLlenas && filtro === 'DISPONIBLE'}
                  onClick={() => alternarFiltroRapido('DISPONIBLE')}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-body-sm tabular-nums transition',
                    !soloLlenas && filtro === 'DISPONIBLE'
                      ? 'border-primary-600 bg-primary-50 font-medium text-primary-700'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300',
                  )}
                >
                  {flota.disponibles} {flota.disponibles === 1 ? 'disponible' : 'disponibles'}
                </button>
              )}
              {flota.llenas.length > 0 && (
                <button
                  type="button"
                  aria-pressed={soloLlenas}
                  onClick={alternarLlenas}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-body-sm tabular-nums transition',
                    soloLlenas
                      ? 'border-warn-500 bg-warn-50 font-medium text-warn-700'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-warn-500/50',
                  )}
                >
                  {flota.llenas.length} al 100 %
                </button>
              )}
              {flota.enRefrigerio.length > 0 && (
                <button
                  type="button"
                  aria-pressed={!soloLlenas && filtro === 'EN_REFRIGERIO'}
                  onClick={() => alternarFiltroRapido('EN_REFRIGERIO')}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-body-sm tabular-nums transition',
                    !soloLlenas && filtro === 'EN_REFRIGERIO'
                      ? 'border-primary-600 bg-primary-50 font-medium text-primary-700'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300',
                  )}
                >
                  {flota.enRefrigerio.length} en refrigerio
                </button>
              )}
              {flota.enMantenimiento.length > 0 && (
                <button
                  type="button"
                  aria-pressed={!soloLlenas && filtro === 'EN_MANTENIMIENTO'}
                  onClick={() => alternarFiltroRapido('EN_MANTENIMIENTO')}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-body-sm tabular-nums transition',
                    !soloLlenas && filtro === 'EN_MANTENIMIENTO'
                      ? 'border-warn-500 bg-warn-50 font-medium text-warn-700'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-warn-500/50',
                  )}
                >
                  {flota.enMantenimiento.length} en mantenimiento
                </button>
              )}
            </div>
          )}
        </section>

        {/* En el panel compacto solo queda lo que no está en Estado: unidades llenas, en refrigerio y en mantenimiento. */}
        {(!compacta || atencion.length > 0) && (
          <section className="px-3 pt-2.5 pb-2.5 border-b border-neutral-200 flex flex-col gap-2">
            <TituloSeccion derecha={atencion.length}>
              {!compacta ? 'Requiere atención' : flota.enMantenimiento.length > 0 ? 'Carga, refrigerio y mantenimiento' : 'Carga completa y refrigerio'}
            </TituloSeccion>
            {atencion.length === 0 && <p className="font-sans text-body-sm text-neutral-600">Ninguna unidad requiere atención.</p>}
            {atencion.map((item) => (
              <FilaConBarra
                key={item.titulo}
                color={item.color}
                titulo={item.titulo}
                detalle={item.detalle}
                detalleMono
                onClick={() => elegirAtencion(item.objetivo)}
                derecha={<ChevronRight className="size-4 shrink-0 self-center text-neutral-400" aria-hidden="true" />}
              />
            ))}
          </section>
        )}

        {/* Todas las unidades: barra de herramientas sticky + lista escaneable con filtros y orden (E06–E17). */}
        <section ref={refUnidades} className="flex flex-col" aria-label="Todas las unidades">
          <div className="sticky top-0 z-10 border-b border-neutral-200 bg-superficie px-3 pt-2.5 pb-2 flex flex-col gap-2">
            <TituloSeccion derecha={`${unidadesFiltradas.length} de ${flota.total}`}>Todas las unidades</TituloSeccion>
            <div className="relative flex items-center">
              <input
                type="search"
                value={termino}
                onChange={(e) => setTermino(e.target.value)}
                placeholder="Buscar unidad por código o tipo (ej. A-01, moto)"
                aria-label="Buscar unidad"
                className="h-8 w-full rounded-control border border-neutral-300 bg-superficie px-2.5 pr-7 text-body-sm text-neutral-900 placeholder-neutral-400 focus:border-primary-600 focus:outline-none focus:ring-1 focus:ring-primary-600"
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
              <>
                <FiltrosPlegables activos={filtrosActivos} onQuitar={quitarFiltros} junto={ordenar}>
                  {busquedaDeUnidades}
                  {estadosDeUnidades}
                </FiltrosPlegables>
                {/* E11: filtro permanente, siempre a la vista. */}
                {rangosDeDistancia}
              </>
            ) : (
              <>
                {ordenar}
                {busquedaDeUnidades}
                {rangosDeDistancia}
                {estadosDeUnidades}
              </>
            )}
          </div>

          <div className="px-3 py-1.5">
            {unidadesFiltradas.length === 0 && (
              <p className="py-2 font-sans text-body-sm text-neutral-600">
                {limite !== null
                  ? magnitud === 'KM'
                    ? 'Ninguna unidad dentro de esa distancia.'
                    : 'Ninguna unidad dentro de ese tiempo.'
                  : termino.trim() !== ''
                    ? 'Ninguna unidad coincide con la búsqueda.'
                    : rangosKm.size > 0
                      ? 'Ninguna unidad en esos rangos de distancia.'
                      : 'Ninguna unidad en este estado.'}
              </p>
            )}
            <ul ref={listaRef} {...propsContenedor} className="flex flex-col">
              {unidadesFiltradas.map((u) => {
                const nivel = nivelDeOcupacion(u.carga, u.capacidad);
                const porcentaje = u.capacidad > 0 ? Math.round((u.carga / u.capacidad) * 100) : null;
                const paraLlegar = minutosParaLlegar(u, reloj);
                const desdeSalida = minutosDesdeSalida(u, reloj);
                const alDestino = kmAlDestino(u);
                const desdeOrigen = kmDesdeOrigen(u);
                const seleccionada = unidadResaltada === u.codigo;
                const entregando = u.estado === 'EN_RUTA' && u.situacion === 'ENTREGANDO';
                const objeto: SeleccionResaltable = { tipo: 'vehiculo', codigo: u.codigo };
                // Primer clic: la marca en la lista y en el mapa, y la centra; con la fila ya marcada, abre su detalle.
                const elegir = () => {
                  if (!onResaltar || seleccionada) {
                    onSeleccionar(objeto);
                    return;
                  }
                  onResaltar(objeto);
                  onCentrar?.(u.posicion);
                };
                return (
                  <li
                    key={u.codigo}
                    data-fila-unidad={u.codigo}
                    aria-current={seleccionada ? 'true' : undefined}
                    className="border-b border-neutral-100 last:border-b-0"
                  >
                    <div className={`flex items-stretch rounded-control ${seleccionada ? 'bg-primary-50 ring-1 ring-primary-600' : ''}`}>
                      <button
                        type="button"
                        onClick={elegir}
                        data-unidad={u.codigo}
                        className="flex-1 min-w-0 py-2 px-1 flex flex-col gap-0.5 text-left text-body-sm hover:bg-neutral-50 rounded-control"
                      >
                        <span className="flex items-center gap-2 w-full">
                          <img src={iconoDeUnidad(u).href} alt="" className="block -my-1 shrink-0" />
                          <span className="font-semibold text-neutral-900 whitespace-nowrap">{u.codigo}</span>
                          <span className={cn(CLASE_ESTADO[u.estado], 'truncate')}>
                            {entregando ? SITUACION_UNIDAD.ENTREGANDO : ESTADO_UNIDAD[u.estado]}
                          </span>
                          <span className={`ml-auto flex items-center gap-1.5 tabular-nums whitespace-nowrap ${TEXTO_SEMAFORO[nivel]}`}>
                            {porcentaje === null ? (
                              '—'
                            ) : (
                              <>
                                <MarcaSemaforo nivel={nivel} titulo={NOMBRE_CARGA[nivel]} />
                                {u.carga}/{u.capacidad} · {porcentaje} %
                              </>
                            )}
                          </span>
                        </span>
                        {entregando && u.tramo && paraLlegar !== null ? (
                          // El servicio es un tramo sin recorrido: "0 km" y "salió" confundían; importa cuándo termina.
                          <span className="pl-10 text-body-sm tabular-nums text-neutral-600">
                            {u.pedidoEnEntrega ? `${u.pedidoEnEntrega} en ` : 'En '}({Math.round(u.tramo.destino.x)},{Math.round(u.tramo.destino.y)}) · termina{' '}
                            {formatearHora(u.tramo.llegada)} · en {formatearDuracion(paraLlegar)}
                          </span>
                        ) : u.tramo && paraLlegar !== null && desdeSalida !== null ? (
                          <>
                            <span className="pl-10 flex flex-wrap items-baseline gap-x-1.5 text-body-sm text-neutral-600 tabular-nums">
                              <span className="font-medium text-neutral-700">
                                Tramo → ({Math.round(u.tramo.destino.x)},{Math.round(u.tramo.destino.y)})
                              </span>{' '}
                              <span className={referencia === 'SALIDA' ? 'text-neutral-900 font-medium' : undefined}>
                                salió {formatearHora(u.tramo.salida)} · hace {formatearDuracion(desdeSalida)}
                                {desdeOrigen !== null && ` · ${formatearKm(desdeOrigen)}`}
                              </span>
                            </span>{' '}
                            <span
                              className={cn(
                                'pl-10 text-body-sm tabular-nums',
                                referencia === 'LLEGADA' ? 'text-neutral-900 font-medium' : 'text-neutral-600',
                              )}
                            >
                              llega {formatearHora(u.tramo.llegada)} · en {formatearDuracion(paraLlegar)}
                              {alDestino !== null && ` · ${formatearKm(alDestino)}`}
                            </span>
                          </>
                        ) : (
                          <span
                            className={cn(
                              'pl-10 text-body-sm tabular-nums',
                              u.estado === 'AVERIADA' ? 'font-medium text-critical-700' : 'text-neutral-600',
                            )}
                          >
                            {detalleSinTramo(u, reloj)}
                          </span>
                        )}
                        {(u.kmPorRecorrer > 0 || u.distanciaRecorridaKm > 0) && (
                          <span className={`pl-10 text-body-sm text-neutral-600 tabular-nums ${compacta ? '' : 'truncate'}`}>
                            Ruta total: <span className={orden === 'KM_RECORRIDOS' ? 'text-neutral-900 font-medium' : undefined}>recorrió {formatearKm(u.distanciaRecorridaKm)}</span>
                            {' · '}
                            <span className={orden === 'KM_POR_RECORRER' ? 'text-neutral-900 font-medium' : undefined}>faltan {formatearKm(u.kmPorRecorrer)}</span>
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSeleccionar(objeto)}
                        aria-label={`Ver detalle de ${u.codigo}`}
                        title="Ver detalle de la unidad"
                        className="flex w-7 max-sm:w-11 shrink-0 items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>

      <div className="shrink-0 border-t border-neutral-200 bg-superficie px-3 py-1.5">
        <p className="text-body-sm text-neutral-600">Clic: ubica en el mapa · 2.º clic o flecha: detalle</p>
      </div>
    </div>
  );
};
