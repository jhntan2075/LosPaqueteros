import React, { useMemo, useState } from 'react';
import { ArrowRight, Copy, Plus, RefreshCw, SearchX, Layers } from 'lucide-react';
import { useEjecuciones } from '../../hooks/useEjecuciones';
import { formatearMiles } from '../../lib/formato';
import type { EjecucionApi } from '../../types/api';
import { Aviso, Boton, Campo, EncabezadoPagina, EstadoVacio, Entrada, Insignia, Pestanas, Tarjeta } from '../ui';
import { estaActiva, estadoVisible, nombreEscenario } from './estadoEjecucion';

// Lista de simulaciones (página de entrada de Simulación): ver y retomar las corridas del servidor, que
// cualquier dispositivo puede abrir, o crear una nueva. Las que siguen vivas se avisan arriba para no tener
// que buscarlas; el resto se explora con búsqueda y filtro por estado.

type Filtro = 'todas' | 'activas' | 'finalizadas' | 'colapsadas';

const POR_PAGINA = 10;

const COINCIDE: Record<Filtro, (ejecucion: EjecucionApi) => boolean> = {
  todas: () => true,
  activas: estaActiva,
  finalizadas: (e) => e.estado === 'FINALIZADA',
  colapsadas: (e) => e.estado === 'COLAPSADA',
};

/** "2026-03-03" y "08:30:00" → "03/03/2026 08:30". */
const inicioSimulado = (ejecucion: EjecucionApi) => {
  const [anio, mes, dia] = ejecucion.fechaInicio.split('-');
  return `${dia}/${mes}/${anio} ${ejecucion.horaInicio.slice(0, 5)}`;
};

const resultadoDe = (ejecucion: EjecucionApi): string | null => {
  const metricas = ejecucion.resultado?.metricas;
  if (!metricas) return null;
  return `${formatearMiles(metricas.entregas)} entregas · ${formatearMiles(metricas.incumplimientos)} fuera de plazo`;
};

interface ListaSimulacionesProps {
  onAbrir: (ejecucion: EjecucionApi) => void;
  onNueva: () => void;
  /** Abre el formulario partiendo de la configuración de una simulación existente. */
  onDuplicar: (ejecucion: EjecucionApi) => void;
}

export const ListaSimulaciones: React.FC<ListaSimulacionesProps> = ({ onAbrir, onNueva, onDuplicar }) => {
  const { ejecuciones, cargando, error, recargar } = useEjecuciones();
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [visibles, setVisibles] = useState(POR_PAGINA);

  // La API entrega de la más antigua a la más nueva; aquí la más reciente va primero.
  const simulaciones = useMemo(() => ejecuciones.filter((e) => e.tipoEscenario !== 'DIA_A_DIA').reverse(), [ejecuciones]);
  const activas = simulaciones.filter(estaActiva);
  const cuenta = (f: Filtro) => simulaciones.filter(COINCIDE[f]).length;

  const texto = busqueda.trim().toLowerCase();
  const coincidencias = simulaciones.filter(
    (e) =>
      COINCIDE[filtro](e) &&
      (texto === '' || e.nombre.toLowerCase().includes(texto) || e.id.toLowerCase().includes(texto)),
  );
  const mostradas = coincidencias.slice(0, visibles);
  const hayFiltros = texto !== '' || filtro !== 'todas';
  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltro('todas');
    setVisibles(POR_PAGINA);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EncabezadoPagina
        titulo="Simulaciones"
        descripcion="Retoma una corrida del servidor o crea una nueva. Todos los dispositivos ven la misma corrida."
        acciones={
          <Boton variante="primario" icono={Plus} onClick={onNueva}>
            Nueva simulación
          </Boton>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto bg-superficie">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
          {activas.map((e) => (
            <Aviso
              key={e.id}
              tono="info"
              titulo={`${e.nombre} · ${estadoVisible(e).texto.toLowerCase()}`}
              accion={
                <Boton variante="secundario" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onAbrir(e)}>
                  Retomar corrida
                </Boton>
              }
            >
              {e.relojSimulado ? `Reloj simulado: ${e.relojSimulado}` : 'Aún no avanza el reloj.'}
            </Aviso>
          ))}

          <Tarjeta
            titulo="Todas las simulaciones"
            descripcion={cargando ? undefined : `${simulaciones.length} en el servidor`}
            divisor
            sinRelleno
            acciones={
              <Boton variante="fantasma" tamano="sm" icono={RefreshCw} onClick={recargar}>
                Actualizar
              </Boton>
            }
          >
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3 border-b border-neutral-200 px-5 py-3">
              <Campo htmlFor="buscar-simulacion" etiqueta="Buscar por nombre o código" className="w-full sm:w-64">
                <Entrada
                  id="buscar-simulacion"
                  type="search"
                  placeholder="Nombre o código (ej. S5D-001)"
                  value={busqueda}
                  onChange={(e) => {
                    setBusqueda(e.target.value);
                    setVisibles(POR_PAGINA);
                  }}
                />
              </Campo>
              <Pestanas
                variante="segmentado"
                etiqueta="Filtrar por estado"
                activa={filtro}
                onCambiar={(f) => {
                  setFiltro(f);
                  setVisibles(POR_PAGINA);
                }}
                opciones={[
                  { id: 'todas', etiqueta: `Todas (${cuenta('todas')})` },
                  { id: 'activas', etiqueta: `En curso (${cuenta('activas')})` },
                  { id: 'finalizadas', etiqueta: `Finalizadas (${cuenta('finalizadas')})` },
                  { id: 'colapsadas', etiqueta: `Colapsadas (${cuenta('colapsadas')})` },
                ]}
              />
            </div>

            {error ? (
              <div className="p-5">
                <Aviso
                  tono="critical"
                  role="alert"
                  accion={
                    <Boton variante="secundario" tamano="sm" onClick={recargar}>
                      Reintentar
                    </Boton>
                  }
                >
                  {error}
                </Aviso>
              </div>
            ) : cargando ? (
              <p role="status" className="px-5 py-10 text-center text-body-sm text-neutral-600">
                Cargando simulaciones…
              </p>
            ) : simulaciones.length === 0 ? (
              <EstadoVacio
                icono={Layers}
                titulo="Aún no hay simulaciones"
                descripcion="Crea la primera: elige el escenario, sube los archivos de pedidos y ejecútala."
                accion={
                  <Boton variante="secundario" icono={Plus} onClick={onNueva}>
                    Crear la primera simulación
                  </Boton>
                }
              />
            ) : coincidencias.length === 0 ? (
              <EstadoVacio
                icono={SearchX}
                titulo="Ninguna simulación coincide"
                descripcion="Prueba con otro nombre o quita el filtro de estado."
                accion={
                  hayFiltros && (
                    <Boton variante="secundario" onClick={limpiarFiltros}>
                      Limpiar filtros
                    </Boton>
                  )
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-body-sm">
                    <caption className="sr-only">Simulaciones del servidor, de la más reciente a la más antigua</caption>
                    <thead>
                      <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-neutral-600">
                        <th scope="col" className="px-5 py-2 font-medium">Estado</th>
                        <th scope="col" className="px-3 py-2 font-medium">Simulación</th>
                        <th scope="col" className="px-3 py-2 font-medium">Tipo</th>
                        <th scope="col" className="hidden px-3 py-2 font-medium md:table-cell">Inicio simulado</th>
                        <th scope="col" className="hidden px-3 py-2 font-medium lg:table-cell">Reloj y resultado</th>
                        <th scope="col" className="px-5 py-2 text-right font-medium">
                          <span className="sr-only">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {mostradas.map((e) => {
                        const estado = estadoVisible(e);
                        const resultado = resultadoDe(e);
                        return (
                          <tr key={e.id} className="border-b border-neutral-200 last:border-0 hover:bg-neutral-50">
                            <td className="px-5 py-2.5 align-middle">
                              <Insignia tono={estado.tono} contorno={estado.contorno} punto={e.estado === 'EN_CURSO' && !e.historica ? 'pulso' : false}>
                                {estado.texto}
                              </Insignia>
                            </td>
                            <td className="max-w-xs px-3 py-2.5 align-middle">
                              <span className="block truncate font-medium text-neutral-900" title={e.nombre}>{e.nombre}</span>
                              <span className="block truncate text-caption text-neutral-600">
                                {e.flota.autos} A · {e.flota.motos} M · {e.flota.bicicletas} B
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 align-middle text-neutral-700">{nombreEscenario(e)}</td>
                            <td className="hidden whitespace-nowrap px-3 py-2.5 align-middle tabular-nums text-neutral-700 md:table-cell">{inicioSimulado(e)}</td>
                            <td className="hidden px-3 py-2.5 align-middle tabular-nums text-neutral-700 lg:table-cell">
                              <span className="block">{e.relojSimulado ?? '—'}</span>
                              {resultado && <span className="block text-caption text-neutral-600">{resultado}</span>}
                            </td>
                            <td className="px-5 py-2.5 align-middle">
                              <div className="flex items-center justify-end gap-1">
                                <Boton
                                  variante="fantasma"
                                  tamano="sm"
                                  icono={Copy}
                                  onClick={() => onDuplicar(e)}
                                  aria-label={`Duplicar la configuración de ${e.nombre}`}
                                  title="Duplicar configuración"
                                />
                                <Boton variante="secundario" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onAbrir(e)}>
                                  {e.historica ? 'Ver resultado' : 'Ver corrida'}
                                </Boton>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-5 py-3 text-body-sm text-neutral-600">
                  <span>
                    Mostrando {mostradas.length} de {coincidencias.length}
                  </span>
                  {mostradas.length < coincidencias.length && (
                    <Boton variante="secundario" tamano="sm" onClick={() => setVisibles((n) => n + POR_PAGINA)}>
                      Mostrar {Math.min(POR_PAGINA, coincidencias.length - mostradas.length)} más
                    </Boton>
                  )}
                </div>
              </>
            )}
          </Tarjeta>
        </div>
      </div>
    </div>
  );
};

