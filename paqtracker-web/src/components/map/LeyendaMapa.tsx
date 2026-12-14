import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import {
  alertaStockBajo,
  RANGO_HOLGURA,
  RANGO_OCUPACION,
  RANGO_STOCK,
  SIMBOLO_AVERIA,
  SIMBOLO_BLOQUEO,
  nombreAveria,
} from '../../config/glosario';
import { useHayRangosPropios, useRangosSemaforo } from '../../hooks/useRangosSemaforo';
import { useRaizDeVentanas } from '../../hooks/useRaizDeVentanas';
import { COLOR_SEMAFORO, NIVELES_CARGA, type NivelCarga } from '../../lib/semaforo';
import { Boton } from '../ui';
import { DialogoRangosSemaforo } from './DialogoRangosSemaforo';
import { CLASE_ANCHO_PANEL_MAPA, CLASE_ENCABEZADO_PANEL, CLASE_PANEL_MAPA } from './panelesMapa';
import { iconoVehiculo } from './iconosVehiculo';
import {
  AlmacenCentral,
  AlmacenIntermedio,
  COLOR_EN_ENTREGA,
  COLOR_RUTA_PENDIENTE,
  COLOR_RUTA_RECORRIDA,
  InsigniaAveria,
  InsigniaRefrigerio,
  InsigniaStockBajo,
  LineaBloqueo,
  MarcaBloqueo,
  MarcaSemaforo,
  MarcadorDestino,
  MarcadorGrupo,
} from './simbolos';
import { GROSOR_RUTA, PUNTEADO_RETORNO, PUNTEADO_RUTA } from '../../lib/rutasMapa';

/** Tramo pendiente según la holgura de su entrega más ajustada, con los nombres de los destinos. */
const RUTAS_POR_HOLGURA = [
  ['VERDE', 'Ruta a tiempo'],
  ['AMBAR', 'Ruta justa de tiempo'],
  ['ROJO', 'Ruta urgente'],
] as const;
import { useTemaOscuro } from '../../hooks/useTemaOscuro';

// Leyenda del mapa: panel flotante y no modal, para usarlo sin dejar de ver el mapa. Qué es cada símbolo y
// qué significa cada color; qué capas se dibujan va aparte, en PanelCapas. El detalle de cada objeto está en
// su tooltip y en el panel lateral.

const ROJO = '#B91C1C';
const VERDE = '#15803D';
const AMBAR = '#C77700';
const GRIS = '#64748B';

/**
 * Símbolo SVG en una caja fija de 28 × 22: `caja` es el rectángulo del símbolo (con su sombra) y se
 * escala para caber, así todos los íconos quedan de una altura parecida y alineados en columna.
 */
const Simbolo: React.FC<{ caja: string; children: React.ReactNode }> = ({ caja, children }) => (
  <svg width="28" height="22" viewBox={caja} className="lienzo-mapa block overflow-visible" aria-hidden="true">
    {children}
  </svg>
);

const IconoUnidad: React.FC<{ tipo: 'AUTO' | 'MOTO' | 'BICICLETA'; hueco?: boolean }> = ({ tipo, hueco = false }) => {
  useTemaOscuro(); // los íconos de unidad se dibujan según el tema
  const icono = iconoVehiculo(tipo, GRIS, hueco);
  return <img src={icono.href} alt="" width={icono.ancho} height={icono.alto} className="block max-w-none" />;
};

/** Fila de símbolo: columna de ícono de ancho fijo, nombre y, opcional, qué codifica en gris. */
const Fila: React.FC<{ simbolo: React.ReactNode; nombre: string; detalle?: string }> = ({ simbolo, nombre, detalle }) => (
  <li className="grid grid-cols-[28px_1fr] items-center gap-x-2.5 min-h-[26px]">
    <span className="h-[22px] flex items-center justify-center">{simbolo}</span>
    <span className="text-body-sm text-neutral-900">
      {nombre}
      {detalle && <span className="text-neutral-600"> · {detalle}</span>}
    </span>
  </li>
);

/** Grupo de la leyenda con su título; se puede plegar y arranca abierto, así nada queda oculto de entrada. */
const Seccion: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <details open className="group/seccion border-t border-neutral-200 first:border-t-0">
    <summary className="flex min-h-8 cursor-pointer list-none items-center px-3 text-overline uppercase text-neutral-600 hover:text-neutral-900 [&::-webkit-details-marker]:hidden">
      {titulo}
      <ChevronDown aria-hidden="true" className="ml-auto size-3.5 group-open/seccion:rotate-180" />
    </summary>
    <div className="px-3 pb-2">{children}</div>
  </details>
);

const NIVELES_HOLGURA: ('ROJO' | 'AMBAR' | 'VERDE')[] = ['ROJO', 'AMBAR', 'VERDE'];
const NOMBRE_COLOR: Record<NivelCarga, string> = { VACIO: 'Vacío', VERDE: 'Verde', AMBAR: 'Ámbar', ROJO: 'Rojo' };

interface LeyendaMapaProps {
  onCerrar: () => void;
}

export const LeyendaMapa: React.FC<LeyendaMapaProps> = ({ onCerrar }) => {
  const [configurando, setConfigurando] = useState(false);
  const raiz = useRaizDeVentanas();
  // Suscrita a los rangos: al guardarlos, la tabla de abajo muestra los nuevos sin esperar a la raíz.
  useRangosSemaforo();
  // En una simulación rigen sus rangos propios, fijados al crearla: cambiar los globales no la alteraría.
  const rangosDeSimulacion = useHayRangosPropios();
  return (
  <section
    aria-label="Leyenda"
    data-sin-zoom
    onPointerDown={(e) => e.stopPropagation()}
    className={`${CLASE_ANCHO_PANEL_MAPA} ${CLASE_PANEL_MAPA} max-h-[calc(100vh-260px)]`}
  >
    <header className={CLASE_ENCABEZADO_PANEL}>
      <h2 className="font-semibold text-body text-neutral-900">Leyenda</h2>
      <button
        type="button"
        onClick={onCerrar}
        aria-label="Cerrar leyenda"
        className="ml-auto size-6 flex items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <X className="size-3.5" />
      </button>
    </header>


    <Seccion titulo="Almacenes">
    <ul>
      <Fila simbolo={<Simbolo caja="-16 -16 32 32"><AlmacenCentral /></Simbolo>} nombre="Almacén central" />
      <Fila
        simbolo={<Simbolo caja="-14 -14 28 28"><AlmacenIntermedio color={VERDE} fraccionStock={0.6} /></Simbolo>}
        nombre="Almacén intermedio"
        detalle="relleno = stock"
      />
      <Fila
        simbolo={
          <Simbolo caja="-14 -14 28 28">
            <AlmacenIntermedio color={ROJO} fraccionStock={0.1} />
            <g transform="translate(11, -10)">
              <InsigniaStockBajo />
            </g>
          </Simbolo>
        }
        nombre={alertaStockBajo()}
      />
    </ul>
    </Seccion>
    <Seccion titulo="Unidades">
    <ul>
      <Fila simbolo={<IconoUnidad tipo="AUTO" />} nombre="Auto" detalle="color = carga" />
      <Fila simbolo={<IconoUnidad tipo="MOTO" />} nombre="Moto" />
      <Fila simbolo={<IconoUnidad tipo="BICICLETA" />} nombre="Bicicleta" />
      <Fila simbolo={<IconoUnidad tipo="AUTO" hueco />} nombre="Unidad vacía" detalle="ícono hueco" />
      <Fila
        simbolo={<Simbolo caja="-16 -16 32 32"><MarcadorGrupo color={ROJO} cantidad={13} /></Simbolo>}
        nombre="Unidades juntas"
        detalle="número = cuántas; borde = peor carga"
      />
      <Fila
        simbolo={<Simbolo caja="-18 -18 36 36"><MarcadorGrupo color={ROJO} cantidad={3} averiadas /></Simbolo>}
        nombre="Unidades juntas con averiadas"
        detalle="anillo punteado"
      />
    </ul>
    </Seccion>
    <Seccion titulo="Averías y refrigerio">
    <ul>
      {([1, 2, 3] as const).map((tipo) => (
        <Fila
          key={tipo}
          simbolo={
            <Simbolo caja="-12 -12 24 24">
              <InsigniaAveria tipo={tipo} restante={0.65} />
            </Simbolo>
          }
          nombre={`Avería ${nombreAveria(tipo).toLowerCase()}`}
          detalle={tipo === 1 ? `${SIMBOLO_AVERIA[tipo]}; anillo = lo que falta` : SIMBOLO_AVERIA[tipo]}
        />
      ))}
      <Fila
        simbolo={
          <Simbolo caja="-12 -12 24 24">
            <InsigniaRefrigerio restante={0.65} />
          </Simbolo>
        }
        nombre="En refrigerio"
        detalle="anillo = lo que falta"
      />
    </ul>
    </Seccion>
    <Seccion titulo="Destinos">
    <ul>
      <Fila simbolo={<Simbolo caja="-14 -14 28 28"><MarcadorDestino color={VERDE} /></Simbolo>} nombre="Destino a tiempo" detalle="color y forma = tiempo restante" />
      <Fila simbolo={<Simbolo caja="-14 -14 28 28"><MarcadorDestino color={AMBAR} /></Simbolo>} nombre="Destino justo de tiempo" />
      <Fila simbolo={<Simbolo caja="-14 -14 28 28"><MarcadorDestino color={ROJO} critico /></Simbolo>} nombre="Destino urgente" />
      <Fila simbolo={<Simbolo caja="-14 -14 28 28"><MarcadorDestino color={COLOR_EN_ENTREGA} /></Simbolo>} nombre="Entregando ahora" detalle="la unidad está en el destino" />
    </ul>
    </Seccion>
    <Seccion titulo="Rutas y bloqueos">
    <ul>
      <Fila
        simbolo={<Simbolo caja="-14 -11 28 22"><line x1="-12" y1="0" x2="12" y2="0" stroke={COLOR_RUTA_RECORRIDA} strokeWidth="2" /></Simbolo>}
        nombre="Tramo recorrido"
      />
      <Fila
        simbolo={
          <Simbolo caja="-14 -11 28 22">
            <line x1="-12" y1="0" x2="12" y2="0" stroke={COLOR_RUTA_PENDIENTE} strokeWidth="2" strokeDasharray={PUNTEADO_RETORNO} />
          </Simbolo>
        }
        nombre="Tramo pendiente"
        detalle="gris: vuelve al almacén"
      />
      {RUTAS_POR_HOLGURA.map(([nivel, nombre]) => (
        <Fila
          key={nivel}
          simbolo={
            <Simbolo caja="-14 -11 28 22">
              <g data-muestra-ruta>
                <line data-casco-ruta x1="-12" y1="0" x2="12" y2="0" stroke="#FFFFFF" strokeWidth={GROSOR_RUTA.MOTO + 2.5} />
                <line x1="-12" y1="0" x2="12" y2="0" stroke={COLOR_SEMAFORO[nivel]} strokeWidth={GROSOR_RUTA.MOTO} strokeDasharray={PUNTEADO_RUTA} />
              </g>
            </Simbolo>
          }
          nombre={nombre}
          detalle={nivel === 'VERDE' ? 'color = entrega más ajustada' : undefined}
        />
      ))}
      <Fila
        simbolo={
          <Simbolo caja="-14 -11 28 22">
            <g data-muestra-ruta>
              {(['AUTO', 'MOTO', 'BICICLETA'] as const).map((tipo, i) => (
                <line key={tipo} x1={-12 + i * 8.5} y1="0" x2={-5.5 + i * 8.5} y2="0" stroke="#334155" strokeWidth={GROSOR_RUTA[tipo]} />
              ))}
            </g>
          </Simbolo>
        }
        nombre="Auto · moto · bicicleta"
        detalle="grosor de la ruta"
      />
      <Fila
        simbolo={
          <Simbolo caja="-14 -11 28 22">
            <LineaBloqueo />
            <MarcaBloqueo />
          </Simbolo>
        }
        nombre="Tramo bloqueado"
        detalle={SIMBOLO_BLOQUEO}
      />
    </ul>
    </Seccion>

    <Seccion titulo="Semáforo">
    <div className="pt-0.5 flex flex-col gap-2.5">
      <table className="w-full text-body-sm tabular-nums">
        <caption className="text-left font-semibold text-body-sm text-neutral-900 pb-1">Semáforo de carga y stock</caption>
        <thead>
          <tr className="text-body-sm text-neutral-600">
            <th scope="col" className="text-left font-normal pb-0.5">Color</th>
            <th scope="col" className="text-right font-normal pb-0.5">Unidad</th>
            <th scope="col" className="text-right font-normal pb-0.5">Almacén</th>
          </tr>
        </thead>
        <tbody>
          {NIVELES_CARGA.map((nivel) => (
            <tr key={nivel} className="h-5 text-neutral-900">
              <th scope="row" className="text-left font-normal whitespace-nowrap">{NOMBRE_COLOR[nivel]}</th>
              <td className="whitespace-nowrap">
                <span className="flex items-center justify-end gap-1.5">
                  <MarcaSemaforo nivel={nivel} />
                  {RANGO_OCUPACION[nivel]}
                </span>
              </td>
              <td className="whitespace-nowrap">
                <span className="flex items-center justify-end gap-1.5">
                  <MarcaSemaforo nivel={nivel} stock />
                  {RANGO_STOCK[nivel]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid grid-cols-[52px_repeat(3,minmax(0,1fr))] gap-x-2 items-center text-body-sm">
        <span className="text-neutral-600">Tiempo restante</span>
        {NIVELES_HOLGURA.map((nivel) => (
          <span key={nivel} className="flex items-center gap-1 whitespace-nowrap tabular-nums text-neutral-900">
            <MarcaSemaforo nivel={nivel} />
            {RANGO_HOLGURA[nivel]}
          </span>
        ))}
      </div>
      <p className="text-body-sm text-neutral-600">
        Tiempo restante de un pedido en ruta: el margen con el que llega su unidad antes de que venza su plazo. Sin
        unidad, lo que falta para que venza.
      </p>
      <p className="text-body-sm text-neutral-600">La forma también indica el nivel, no solo el color.</p>
      {rangosDeSimulacion ? (
        <p className="text-body-sm text-neutral-600">
          Estos son los rangos de esta simulación, fijados al crearla. Los globales se cambian en Configuración y rigen en las
          simulaciones nuevas.
        </p>
      ) : (
        <Boton tamano="sm" variante="secundario" onClick={() => setConfigurando(true)} className="self-start">
          Configurar rangos
        </Boton>
      )}
    </div>
    </Seccion>
    {/* En un portal: la leyenda tiene scroll propio y el diálogo debe cubrir toda la pantalla (o el módulo ampliado). */}
    {configurando && createPortal(<DialogoRangosSemaforo onCerrar={() => setConfigurando(false)} />, raiz)}
  </section>
  );
};
