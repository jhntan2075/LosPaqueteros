import React from 'react';
import { Activity, LayoutDashboard, Package, Truck, Warehouse, X, type LucideIcon } from 'lucide-react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_CARGA, NOMBRE_STOCK } from '../../config/glosario';
import { CONSULTA_PANTALLA_BAJA, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useFlechasPestanas } from '../../hooks/useFlechasPestanas';
import { PESTANAS_OPERACION, TITULO_OPERACION } from '../../hooks/useNavegacionPanel';
import { alertasOperacion, desgloseUrgentes, type AlertaOperacion } from '../../lib/atencion';
import { cn } from '../../lib/clases';
import { conteoHolgura } from '../../lib/indicadoresOperacion';
import { estadoFlota, ocupacionAlmacenes, ocupacionFlota, peorAlmacen, type OcupacionGlobal } from '../../lib/operacion';
import { COLOR_SEMAFORO, COLOR_STOCK, TEXTO_SEMAFORO, TEXTO_STOCK } from '../../lib/semaforo';
import type { PestanaPanel } from '../../types/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { Anillo, type Arco } from './AnilloPanel';

// Barra de pestañas de Operación y de la corrida: cada pestaña muestra su dato sin abrir nada (G01–G04: ocupación global de la
// flota y de los almacenes, en número y semáforo). Cerrada es vertical, junto al mapa; abierta va arriba del
// panel. Es la misma lista, en el mismo orden y con las mismas cifras. Todas tienen la misma anatomía: anillo
// con el ícono del sistema, cifra, una línea que la explica (solo cerrada) y nombre. Eventos va aparte porque
// no dice cómo está la operación sino qué pasó.

/** 'riel': vertical, cerrada. 'tablero': arriba del panel abierto. 'fila': cerrada, bajo el mapa en celular. */
export type FormaBarra = 'riel' | 'tablero' | 'fila';

interface BarraInstrumentosProps {
  forma: FormaBarra;
  /** Pestaña abierta; null con el panel cerrado. */
  activa: PestanaPanel | null;
  onSeleccionar: (pestana: PestanaPanel) => void;
  /** En celular el panel abierto ocupa todo: el botón para cerrarlo va aquí. */
  onOcultar?: () => void;
  /** La pantalla tiene los atajos 1–5: la descripción emergente los nombra. */
  conAtajos?: boolean;
  className?: string;
}

interface Instrumento {
  lectura: string;
  descripcion: string;
  dibujo: (tam: number) => React.ReactNode;
  valor: React.ReactNode;
  /** Línea que explica la cifra, solo en la barra cerrada. */
  linea: React.ReactNode;
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** Lado del ícono, en unidades del anillo (44). Eventos usa el mismo aunque no tenga anillo. */
const LADO_ICONO = 18;

/** Anillo con el ícono de la categoría al centro (los íconos de lucide que fija el sistema de diseño). */
const anillo = (tam: number, Icono: LucideIcon, arcos?: Arco[]) => (
  <Anillo tam={tam} arcos={arcos}>
    <Icono x={-LADO_ICONO / 2} y={-LADO_ICONO / 2} width={LADO_ICONO} height={LADO_ICONO} aria-hidden="true" />
  </Anillo>
);

/** El anillo de Resumen reparte los asuntos urgentes por tipo: avería, stock bajo y pedidos críticos. */
const arcosDeUrgentes = (urgentes: AlertaOperacion[]): Arco[] =>
  urgentes.length === 0
    ? [{ fraccion: 1, clase: 'stroke-ok-600' }]
    : (['flota', 'almacenes', 'pedidos'] as const).map((grupo) => ({
        fraccion: urgentes.filter((a) => a.grupo === grupo).length / urgentes.length,
        clase: 'stroke-critical-600',
      }));

/** Flota y almacenes: porcentaje con su semáforo en color y forma, y el anillo con el mismo dato. */
const ocupacion = (nombre: string, { nivel, fraccion, cantidad, capacidad }: OcupacionGlobal, stock: boolean, sinDatos: string) => {
  if (fraccion === null || !nivel) {
    return { lectura: `${nombre}: ${sinDatos}`, valor: <span className="text-neutral-600">—</span>, arcos: [] };
  }
  const porcentaje = Math.round(fraccion * 100);
  const nombres = stock ? NOMBRE_STOCK : NOMBRE_CARGA;
  return {
    lectura: `${nombre}: ${porcentaje} %, ${nombres[nivel].toLowerCase()} (${cantidad} de ${capacidad})`,
    valor: (
      <>
        <MarcaSemaforo nivel={nivel} stock={stock} />
        <span className={(stock ? TEXTO_STOCK : TEXTO_SEMAFORO)[nivel]}>{porcentaje} %</span>
      </>
    ),
    arcos: [{ fraccion: Math.min(1, fraccion), color: (stock ? COLOR_STOCK : COLOR_SEMAFORO)[nivel] }],
  };
};

function useInstrumentos(): Record<string, Instrumento> {
  const datos = useDatosOperacion();
  const alertas = alertasOperacion(datos);
  const criticas = alertas.filter((a) => a.gravedad === 'critica');
  const urgentes = criticas.length;
  const holgura = conteoHolgura(datos);
  const { disponibles } = estadoFlota(datos);
  const flota = ocupacion('Flota', ocupacionFlota(datos.flota), false, 'sin unidades fuera');
  const almacenes = ocupacion('Almacenes', ocupacionAlmacenes(datos.almacenes), true, 'sin datos de stock');
  const peor = peorAlmacen(datos.almacenes);
  const almacenPeor = peor && ALMACENES.find((a) => a.id === peor.id)!;
  const libres = `${disponibles} ${plural(disponibles, 'disponible', 'disponibles')}`;
  const ultimo = datos.eventos[0]?.hora;
  const parte = (n: number) => (holgura.activos === 0 ? 0 : n / holgura.activos);

  return {
    resumen: {
      lectura: urgentes === 0 ? 'Resumen, nada urgente' : `Resumen, ${urgentes} ${plural(urgentes, 'asunto urgente', 'asuntos urgentes')}`,
      descripcion: urgentes === 0 ? 'Totales y lo que requiere atención' : desgloseUrgentes(alertas),
      // Ícono fijo: el estado lo dicen el anillo y la cifra; un ícono que cambia de forma no se aprende como el de la pestaña.
      dibujo: (tam) => anillo(tam, LayoutDashboard, arcosDeUrgentes(criticas)),
      valor:
        urgentes > 0 ? (
          <>
            <MarcaSemaforo nivel="ROJO" />
            <span className="text-critical-600">{urgentes}</span>
          </>
        ) : (
          <>
            <MarcaSemaforo nivel="VERDE" />
            <span className="text-ok-700">al día</span>
          </>
        ),
      linea: urgentes === 0 ? 'sin urgentes' : plural(urgentes, 'urgente', 'urgentes'),
    },
    pedidos: {
      lectura: `Pedidos, ${holgura.rojo} ${plural(holgura.rojo, 'urgente', 'urgentes')} de ${holgura.activos} activos`,
      descripcion: 'Pedidos activos repartidos por tiempo restante',
      dibujo: (tam) =>
        anillo(tam, Package, [
          { fraccion: parte(holgura.rojo), clase: 'stroke-critical-600' },
          // Ámbar oscuro: el claro no llega a 3:1 sobre la superficie.
          { fraccion: parte(holgura.ambar), clase: 'stroke-warn-700' },
          { fraccion: parte(holgura.verde), clase: 'stroke-ok-600' },
        ]),
      valor:
        holgura.rojo > 0 ? (
          <>
            <MarcaSemaforo nivel="ROJO" />
            <span className="text-critical-600">{holgura.rojo}</span>
          </>
        ) : (
          <span className="text-neutral-600">0</span>
        ),
      linea: plural(holgura.rojo, 'urgente', 'urgentes'),
    },
    flota: {
      lectura: `${flota.lectura}, ${libres}`,
      descripcion: 'Paquetes a bordo sobre la capacidad de las unidades fuera del almacén',
      dibujo: (tam) => anillo(tam, Truck, flota.arcos),
      valor: flota.valor,
      // El porcentaje es la carga a bordo: se dice, para no leerlo como unidades disponibles.
      linea: flota.arcos.length > 0 ? 'de carga' : 'sin salidas',
    },
    almacenes: {
      lectura: peor ? `${almacenes.lectura}; el más bajo, ${almacenPeor!.nombre} con ${peor.porcentaje} %` : almacenes.lectura,
      descripcion: 'Stock total de los almacenes intermedios sobre su capacidad total',
      dibujo: (tam) => anillo(tam, Warehouse, almacenes.arcos),
      valor: almacenes.valor,
      linea: peor ? (
        <span className={cn('font-semibold', TEXTO_STOCK[peor.nivel])}>
          {almacenPeor!.nombreCorto}: {peor.porcentaje} %
        </span>
      ) : (
        'de stock'
      ),
    },
    bitacora: {
      lectura: ultimo ? `Eventos, el último a las ${ultimo}` : 'Eventos',
      descripcion: datos.tipoEscenario === 'DIA_A_DIA' ? 'Qué ha pasado en la operación' : 'Qué ha pasado en la corrida',
      dibujo: (tam) => anillo(tam, Activity),
      // Hasta el minuto: los segundos no ayudan a leer cuándo fue.
      valor: <span className="text-neutral-600">{ultimo?.slice(0, 5) ?? '—'}</span>,
      linea: ultimo ? 'último' : 'sin eventos',
    },
  };
}

const TAM: Record<FormaBarra, number> = { riel: 44, tablero: 36, fila: 32 };
const TAM_COMPACTO = 26;

const CLASE_BARRA: Record<FormaBarra, string> = {
  riel: 'min-h-0 w-full flex-1 flex-col gap-1 overflow-y-auto p-1',
  tablero: 'min-w-0 flex-1 items-stretch p-1',
  fila: 'w-full items-stretch border-t border-neutral-200 py-1',
};

const CLASE_PESTANA: Record<FormaBarra, string> = {
  riel: 'shrink-0 py-1.5',
  // A 320 px cada pestaña toma el ancho de su nombre: repartido por igual, "Almacenes" no cabe.
  tablero: 'min-w-0 flex-1 py-1 max-[359px]:flex-auto',
  fila: 'mx-px min-w-0 flex-1 py-0.5',
};

export const BarraInstrumentos: React.FC<BarraInstrumentosProps> = ({ forma, activa, onSeleccionar, onOcultar, conAtajos = true, className }) => {
  const instrumentos = useInstrumentos();
  const teclado = useFlechasPestanas(PESTANAS_OPERACION, activa, onSeleccionar);
  // En una pantalla baja la barra cerrada achica los anillos y deja solo la cifra y el nombre.
  const compacta = useConsultaMedios(CONSULTA_PANTALLA_BAJA) && forma === 'riel';
  const lista = (
    <nav
      aria-label="Paneles del mapa"
      role="tablist"
      aria-orientation={forma === 'riel' ? 'vertical' : 'horizontal'}
      className={cn('flex bg-superficie', CLASE_BARRA[forma], compacta && 'gap-0 py-0', forma !== 'tablero' && className)}
    >
      {PESTANAS_OPERACION.map((tipo, indice) => {
        const { lectura, descripcion, dibujo, valor, linea } = instrumentos[tipo];
        const esActiva = activa === tipo;
        return (
          <React.Fragment key={tipo}>
            {tipo === 'bitacora' && (
              <span
                data-separador
                aria-hidden="true"
                className={cn('shrink-0 bg-neutral-200', forma === 'riel' ? 'mx-3 h-px' : 'mx-0.5 my-1.5 w-px self-stretch')}
              />
            )}
            <button
              {...teclado(indice)}
              type="button"
              role="tab"
              data-pestana={tipo}
              aria-selected={esActiva}
              aria-label={lectura}
              title={conAtajos ? `${descripcion} (${indice + 1})` : descripcion}
              onClick={() => onSeleccionar(tipo)}
              className={cn(
                'group relative flex flex-col items-center rounded-control outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600',
                CLASE_PESTANA[forma],
                compacta && 'py-0.5',
                // Azul 50 y borde: sobre el azul 100 de la barra superior, el verde y el ámbar no llegan a 4,5:1.
                esActiva && 'bg-primary-50 ring-1 ring-inset ring-primary-600 hover:bg-primary-50',
              )}
            >
              {dibujo(compacta ? TAM_COMPACTO : TAM[forma])}
              <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-body font-semibold leading-4 tabular-nums">{valor}</span>
              {forma === 'riel' && !compacta && (
                <span data-linea className="whitespace-nowrap text-body-sm leading-[14px] text-neutral-600">
                  {linea}
                </span>
              )}
              <span
                data-rotulo
                className={cn('whitespace-nowrap text-body-sm leading-[14px]', esActiva ? 'font-semibold text-primary-700' : 'text-neutral-600')}
              >
                {TITULO_OPERACION[tipo]}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
  if (forma !== 'tablero') return lista;
  return (
    <div className={cn('flex w-full shrink-0 items-stretch border-b border-neutral-200 bg-superficie', className)}>
      {lista}
      {onOcultar && (
        <button
          type="button"
          onClick={onOcultar}
          aria-label="Ocultar panel"
          title={conAtajos ? 'Ocultar panel ( ] )' : 'Ocultar panel'}
          className="flex min-w-8 items-center justify-center text-neutral-600 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
