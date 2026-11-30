import React from 'react';
import { X } from 'lucide-react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_CARGA, NOMBRE_STOCK } from '../../config/glosario';
import { CONSULTA_PANTALLA_BAJA, useConsultaMedios } from '../../hooks/useConsultaMedios';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useFlechasPestanas } from '../../hooks/useFlechasPestanas';
import { PESTANAS_OPERACION, TITULO_OPERACION } from '../../hooks/useNavegacionPanel';
import { alertasOperacion, desgloseUrgentes } from '../../lib/atencion';
import { cn } from '../../lib/clases';
import { conteoHolgura } from '../../lib/indicadoresOperacion';
import { estadoFlota, ocupacionAlmacenes, ocupacionFlota, peorAlmacen, type OcupacionGlobal } from '../../lib/operacion';
import { COLOR_SEMAFORO, COLOR_STOCK, TEXTO_SEMAFORO, TEXTO_STOCK } from '../../lib/semaforo';
import type { PestanaPanel } from '../../types/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { Anillo, GlifoBodega, GlifoCaja, GlifoEventos, GlifoMoto } from './glifosPanel';

// Barra de pestañas de Operación: cada pestaña muestra su dato sin abrir nada (G01–G04: ocupación global de la
// flota y de los almacenes, en número y semáforo). Cerrada es vertical, junto al mapa; abierta va arriba del
// panel. Es la misma lista, en el mismo orden y con las mismas cifras.

/** 'riel': vertical, cerrada. 'tablero': arriba del panel abierto. 'fila': cerrada, bajo el mapa en celular. */
export type FormaBarra = 'riel' | 'tablero' | 'fila';

interface BarraInstrumentosProps {
  forma: FormaBarra;
  /** Pestaña abierta; null con el panel cerrado. */
  activa: PestanaPanel | null;
  onSeleccionar: (pestana: PestanaPanel) => void;
  /** En celular el panel abierto ocupa todo: el botón para cerrarlo va aquí. */
  onOcultar?: () => void;
  className?: string;
}

interface Instrumento {
  lectura: string;
  descripcion: string;
  dibujo: (tam: number) => React.ReactNode;
  valor: React.ReactNode;
  /** Líneas bajo la cifra, solo en la barra cerrada. */
  extra?: React.ReactNode[];
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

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
  const urgentes = alertas.filter((a) => a.gravedad === 'critica').length;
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
      lectura: urgentes === 0 ? 'Estado, nada urgente' : `Estado, ${urgentes} ${plural(urgentes, 'asunto urgente', 'asuntos urgentes')}`,
      descripcion: urgentes === 0 ? 'Totales y lo que requiere atención' : desgloseUrgentes(alertas),
      dibujo: (tam) => (
        <Anillo tam={tam} arcos={[{ fraccion: 1, clase: urgentes > 0 ? 'stroke-critical-600' : 'stroke-ok-600' }]}>
          <text y="5.5" textAnchor="middle" fontSize="16" fontWeight="600" fill="currentColor">
            {urgentes}
          </text>
        </Anillo>
      ),
      valor:
        urgentes > 0 ? (
          <span className="text-critical-600">{plural(urgentes, 'urgente', 'urgentes')}</span>
        ) : (
          <span className="text-ok-700">al día</span>
        ),
    },
    pedidos: {
      lectura: `Pedidos, ${holgura.rojo} ${plural(holgura.rojo, 'crítico', 'críticos')} de ${holgura.activos} activos`,
      descripcion: 'Pedidos activos repartidos por holgura',
      dibujo: (tam) => (
        <Anillo
          tam={tam}
          arcos={[
            { fraccion: parte(holgura.rojo), clase: 'stroke-critical-600' },
            { fraccion: parte(holgura.ambar), clase: 'stroke-warn-500' },
            { fraccion: parte(holgura.verde), clase: 'stroke-ok-600' },
          ]}
        >
          <GlifoCaja />
        </Anillo>
      ),
      valor:
        holgura.rojo > 0 ? (
          <>
            <MarcaSemaforo nivel="ROJO" />
            <span className="text-critical-600">{holgura.rojo}</span>
          </>
        ) : (
          <span className="text-neutral-600">0</span>
        ),
      extra: [plural(holgura.rojo, 'crítico', 'críticos')],
    },
    flota: {
      lectura: `${flota.lectura}, ${libres}`,
      descripcion: 'Paquetes a bordo sobre la capacidad de las unidades fuera del almacén',
      dibujo: (tam) => (
        <Anillo tam={tam} arcos={flota.arcos}>
          <GlifoMoto />
        </Anillo>
      ),
      valor: flota.valor,
      // El porcentaje es la carga a bordo: se dice, para no leerlo como unidades disponibles.
      extra: ['de carga', libres],
    },
    almacenes: {
      lectura: peor ? `${almacenes.lectura}; el más bajo, ${almacenPeor!.nombre} con ${peor.porcentaje} %` : almacenes.lectura,
      descripcion: 'Stock total de los almacenes intermedios sobre su capacidad total',
      extra: peor
        ? [
            <span key="peor" className={cn('font-semibold', TEXTO_STOCK[peor.nivel])}>
              {almacenPeor!.nombreCorto}: {peor.porcentaje} %
            </span>,
          ]
        : undefined,
      dibujo: (tam) => (
        <Anillo tam={tam} arcos={almacenes.arcos}>
          <GlifoBodega />
        </Anillo>
      ),
      valor: almacenes.valor,
    },
    bitacora: {
      lectura: ultimo ? `Eventos, el último a las ${ultimo}` : 'Eventos',
      descripcion: 'Bitácora de la operación',
      dibujo: (tam) => (
        <Anillo tam={tam}>
          <g transform="scale(1.15)">
            <GlifoEventos />
          </g>
        </Anillo>
      ),
      valor: <span className="text-neutral-600">{ultimo ?? '—'}</span>,
    },
  };
}

const TAM: Record<FormaBarra, number> = { riel: 44, tablero: 36, fila: 32 };
const TAM_COMPACTO = 26;

const CLASE_BARRA: Record<FormaBarra, string> = {
  riel: 'h-full w-full flex-col gap-1 overflow-y-auto border-l border-neutral-200 py-1.5',
  tablero: 'min-w-0 flex-1 items-stretch px-1 pt-1.5',
  fila: 'w-full items-stretch border-t border-neutral-200 py-1',
};

const CLASE_PESTANA: Record<FormaBarra, string> = {
  riel: "shrink-0 py-1.5 before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-r before:content-[''] hover:before:bg-info-600",
  tablero: 'min-w-0 flex-1 rounded-t-card pb-2 pt-1',
  fila: 'min-w-0 flex-1 py-0.5',
};

export const BarraInstrumentos: React.FC<BarraInstrumentosProps> = ({ forma, activa, onSeleccionar, onOcultar, className }) => {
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
        const { lectura, descripcion, dibujo, valor, extra } = instrumentos[tipo];
        const esActiva = activa === tipo;
        return (
          <button
            key={tipo}
            {...teclado(indice)}
            type="button"
            role="tab"
            data-pestana={tipo}
            aria-selected={esActiva}
            aria-label={lectura}
            title={descripcion}
            onClick={() => onSeleccionar(tipo)}
            className={cn(
              'relative flex flex-col items-center outline-none hover:bg-primary-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600',
              CLASE_PESTANA[forma],
              compacta && 'py-0.5',
              esActiva && "bg-primary-50 after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t after:bg-primary-600 after:content-['']",
            )}
          >
            {dibujo(compacta ? TAM_COMPACTO : TAM[forma])}
            <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-body font-semibold leading-4 tabular-nums">{valor}</span>
            {forma === 'riel' &&
              !compacta &&
              extra?.map((linea, i) => (
                <span key={i} className="whitespace-nowrap text-body-sm leading-[14px] text-neutral-600">
                  {linea}
                </span>
              ))}
            <span
              data-rotulo
              className={cn('whitespace-nowrap text-body-sm leading-[14px]', esActiva ? 'font-semibold text-neutral-900' : 'text-neutral-600')}
            >
              {TITULO_OPERACION[tipo]}
            </span>
          </button>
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
          className="flex min-w-8 items-center justify-center text-neutral-600 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
