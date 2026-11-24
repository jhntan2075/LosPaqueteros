import React from 'react';
import { ALMACENES } from '../../config/dominio';
import { NOMBRE_CARGA } from '../../config/glosario';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { cantidadBloqueos, estadoFlota } from '../../lib/operacion';
import { FONDO_SEMAFORO, nivelDeOcupacion, nivelDeStock } from '../../lib/semaforo';
import type { SeleccionPanel } from '../../types/operacion';
import { MarcaSemaforo } from '../map/simbolos';
import { TituloGrupo } from '../ui';

// Recursos del panel "Estado de la operación": flota por estado y por carga, almacenes con su semáforo y red vial.

const ETIQUETA_TIPO = { AUTO: 'Auto', MOTO: 'Moto', BICICLETA: 'Bici' } as const;

const Seccion: React.FC<{ titulo: string; derecha?: React.ReactNode; children: React.ReactNode }> = ({ titulo, derecha, children }) => (
  <section className="px-3 py-2.5 border-b border-neutral-200 flex flex-col gap-2">
    <TituloGrupo nivel={3} derecha={derecha} className="gap-3">
      {titulo}
    </TituloGrupo>
    {children}
  </section>
);

const claseFilaAlmacen = 'w-full flex items-center gap-2 px-1 py-1.5 rounded text-body-sm text-left hover:bg-neutral-50';

export const RecursosOperacion: React.FC<{ onSeleccionar: (seleccion: SeleccionPanel) => void }> = ({ onSeleccionar }) => {
  const datos = useDatosOperacion();
  const flota = estadoFlota(datos);
  const bloqueos = cantidadBloqueos(datos);
  const estados = [
    { clave: 'ruta', etiqueta: 'En ruta', valor: flota.enRuta, clase: 'bg-info-600' },
    { clave: 'refrigerio', etiqueta: 'Refrigerio', valor: flota.enRefrigerio.length, clase: 'bg-neutral-400' },
    { clave: 'disponibles', etiqueta: 'Disponibles', valor: flota.disponibles, clase: 'bg-neutral-200' },
    { clave: 'turno', etiqueta: 'Fuera de turno', valor: flota.fueraDeTurno, clase: 'bg-neutral-100 border border-neutral-300' },
    { clave: 'averiadas', etiqueta: 'Averiadas', valor: flota.averiadas.length, clase: 'bg-critical-600' },
  ];

  return (
    <div className="flex flex-col">
      <Seccion
        titulo={`Flota · ${flota.total} unidades`}
        derecha={
          <button type="button" onClick={() => onSeleccionar({ tipo: 'flota' })} className="font-sans text-body-sm font-medium text-primary-600 hover:underline">
            Ver la flota
          </button>
        }
      >
        <div role="group" aria-label="Unidades por estado" className="flex flex-wrap gap-x-3 gap-y-1">
          {estados.map(({ clave, etiqueta, valor, clase }) => (
            <span key={clave} className="flex items-center gap-1.5 text-body-sm whitespace-nowrap">
              <span aria-hidden="true" className={`size-2 rounded-sm shrink-0 ${clase}`} />
              <span>
                <span className="tabular-nums font-medium text-neutral-900">{valor}</span> <span className="font-sans text-neutral-600">{etiqueta}</span>
              </span>
            </span>
          ))}
        </div>
        <div role="group" aria-label="Carga a bordo por tipo" className="flex flex-col gap-1">
          {flota.porTipo.map(({ tipo, enRuta, total, carga, capacidad, cargaABordo }) => {
            const nivel = cargaABordo === null ? null : nivelDeOcupacion(carga, capacidad);
            return (
              <span key={tipo} className="flex items-center gap-2 text-body-sm">
                <span className="font-sans text-neutral-900">{`${ETIQUETA_TIPO[tipo]} ${enRuta}/${total}`}</span>
                {nivel ? (
                  <span className="ml-auto flex items-center gap-1.5 tabular-nums text-neutral-900">
                    <MarcaSemaforo nivel={nivel} titulo={NOMBRE_CARGA[nivel]} />
                    {`${Math.round((cargaABordo ?? 0) * 100)} %`}
                  </span>
                ) : (
                  <span className="ml-auto tabular-nums text-neutral-600">—</span>
                )}
              </span>
            );
          })}
        </div>
      </Seccion>

      <Seccion titulo="Almacenes">
        <ul className="flex flex-col gap-1">
          {ALMACENES.map((almacen) => {
            const estado = datos.almacenes.find((a) => a.id === almacen.id);
            const abrir = () => onSeleccionar({ tipo: 'almacen', codigo: almacen.id });
            const conStock = almacen.id !== 'CENTRAL' && estado?.stock != null && estado.capacidad != null && estado.capacidad > 0;
            if (!conStock) {
              const central = almacen.id === 'CENTRAL';
              return (
                <li key={almacen.id}>
                  <button type="button" onClick={abrir} aria-label={`${almacen.nombre}: ${central ? 'sin tope' : 'sin datos'}`} className={claseFilaAlmacen}>
                    <span className="font-sans text-neutral-900">{almacen.nombreCorto}</span>
                    <span className="ml-auto text-neutral-600">{central ? 'sin tope' : '—'}</span>
                  </button>
                </li>
              );
            }
            const stock = estado.stock as number;
            const capacidad = estado.capacidad as number;
            const pct = Math.round((stock / capacidad) * 100);
            const nivel = nivelDeStock(stock, capacidad);
            return (
              <li key={almacen.id}>
                <button
                  type="button"
                  onClick={abrir}
                  aria-label={`${almacen.nombre}: ${pct} %, ${NOMBRE_CARGA[nivel].toLowerCase()}${estado.stockBajo ? ', stock bajo' : ''}`}
                  className={claseFilaAlmacen}
                >
                  <span aria-hidden="true" className="font-sans text-neutral-900 w-12 shrink-0">
                    {almacen.nombreCorto}
                  </span>
                  <span aria-hidden="true" className="flex-1 h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                    <span className={`block h-full rounded-full ${FONDO_SEMAFORO[nivel]}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </span>
                  <MarcaSemaforo nivel={nivel} />
                  <span aria-hidden="true" className="tabular-nums text-neutral-900 w-10 text-right">{`${pct} %`}</span>
                  {estado.stockBajo && (
                    <span aria-hidden="true" className="size-4 rounded-full bg-neutral-900 text-sobre-color text-caption font-semibold flex items-center justify-center shrink-0">
                      !
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </Seccion>

      <Seccion titulo="Red vial">
        <p className="font-sans text-body-sm text-neutral-900">{`${bloqueos} ${bloqueos === 1 ? 'bloqueo activo' : 'bloqueos activos'}`}</p>
      </Seccion>
    </div>
  );
};
