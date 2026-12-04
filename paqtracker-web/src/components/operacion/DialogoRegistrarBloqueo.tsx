import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useBloqueos } from '../../hooks/useBloqueos';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';
import { useDatosOperacion } from '../../hooks/useDatosOperacion';
import { useFocoAtrapado } from '../../hooks/useFocoAtrapado';
import { leerPuntos } from '../../lib/bloqueos';
import { formatearHora } from '../../lib/formato';
import type { RegistroBloqueosApi } from '../../types/api';
import { Aviso, Boton, Entrada, Pestanas } from '../ui';

// Registro de bloqueos en el día a día (paso 1 de la prueba del curso). A mano: vértices y vigencia. Desde
// archivo: el formato del curso, con los días contados desde el inicio del mes en curso. El servidor replanifica
// en el acto y las unidades en ruta que cruzarían el bloqueo lo rodean.

type Modo = 'manual' | 'archivo';

/** Vigencia por defecto de un bloqueo a mano. */
const HORAS_POR_DEFECTO = 4;
/** Errores del archivo que se listan; el resto se resume. */
const ERRORES_VISIBLES = 5;
const EJEMPLO_PUNTOS = '23,17,28,17';
const EJEMPLO_LINEA = '01d01h10m-31d23h40m:23,17,28,17';

interface DialogoRegistrarBloqueoProps {
  onCerrar: () => void;
  onRegistrado: (respuesta: RegistroBloqueosApi) => void;
}

/** Valor de un <input type="datetime-local"> (hora local, al minuto). */
const aValorFechaHora = (fecha: Date) => {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
};

const desplazar = (fecha: Date, horas: number) => {
  const nueva = new Date(fecha.getTime() + horas * 3_600_000);
  nueva.setSeconds(0, 0);
  return nueva;
};

export const DialogoRegistrarBloqueo: React.FC<DialogoRegistrarBloqueoProps> = ({ onCerrar, onRegistrado }) => {
  const datos = useDatosOperacion();
  const { registrar, subirArchivo } = useBloqueos();
  const [modo, setModo] = useState<Modo>('manual');
  const [puntosTexto, setPuntosTexto] = useState('');
  const [desdeTexto, setDesdeTexto] = useState(() => aValorFechaHora(desplazar(datos.reloj, 0)));
  const [hastaTexto, setHastaTexto] = useState(() => aValorFechaHora(desplazar(datos.reloj, HORAS_POR_DEFECTO)));
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [erroresArchivo, setErroresArchivo] = useState<string[]>([]);
  const dialogo = useRef<HTMLDivElement>(null);
  const primerCampo = useRef<HTMLInputElement>(null);

  useCerrarConEscape(!enviando, onCerrar);
  useFocoAtrapado(dialogo);
  useEffect(() => {
    primerCampo.current?.focus();
  }, [modo]);

  const lectura = leerPuntos(puntosTexto);
  const desdeMs = new Date(desdeTexto).getTime();
  const hastaMs = new Date(hastaTexto).getTime();
  const errorVigencia =
    Number.isNaN(desdeMs) || Number.isNaN(hastaMs)
      ? 'Ingresa la fecha y la hora de inicio y de fin.'
      : hastaMs <= desdeMs
        ? 'El fin debe ser posterior al inicio.'
        : hastaMs <= datos.reloj.getTime()
          ? `El fin debe ser posterior a la hora del reloj (${formatearHora(datos.reloj)}).`
          : null;
  const errorPuntos = puntosTexto.trim() === '' ? null : lectura.error;
  const listo = !enviando && (modo === 'manual' ? lectura.puntos !== null && errorVigencia === null : archivo !== null);

  const confirmar = async () => {
    setEnviando(true);
    setError(null);
    setErroresArchivo([]);
    try {
      if (modo === 'manual' && lectura.puntos) {
        onRegistrado(await registrar({ inicioMs: desdeMs, finMs: hastaMs, puntos: lectura.puntos }));
        return;
      }
      if (modo === 'archivo' && archivo) {
        const respuesta = await subirArchivo(archivo);
        if (respuesta.errores.length === 0) {
          onRegistrado(respuesta);
          return;
        }
        setErroresArchivo(respuesta.errores);
        setError('El archivo tiene líneas inválidas: no se registró ningún bloqueo.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el bloqueo. Inténtalo de nuevo.');
    }
    setEnviando(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" data-sin-zoom>
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registrar-bloqueo-titulo"
        className="bg-superficie rounded-card shadow-overlay border border-neutral-200 w-full max-w-[480px] flex flex-col max-h-full"
      >
        <header className="h-12 px-5 flex items-center border-b border-neutral-200 shrink-0">
          <h2 id="registrar-bloqueo-titulo" className="text-title text-neutral-900">
            Registrar bloqueo
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            aria-label="Cerrar"
            className="ml-auto size-7 flex items-center justify-center rounded-control text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="px-5 py-4 flex flex-col gap-4 overflow-y-auto text-body">
          <Pestanas
            etiqueta="Forma de registro"
            variante="segmentado"
            activa={modo}
            onCambiar={(id) => {
              setModo(id);
              setError(null);
              setErroresArchivo([]);
            }}
            opciones={[
              { id: 'manual', etiqueta: 'A mano', panel: 'bloqueo-panel-manual' },
              { id: 'archivo', etiqueta: 'Desde archivo', panel: 'bloqueo-panel-archivo' },
            ]}
            className="self-start"
          />

          {modo === 'manual' ? (
            <div id="bloqueo-panel-manual" role="tabpanel" className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-body-sm text-neutral-700">Vértices del tramo bloqueado</span>
                <Entrada
                  ref={primerCampo}
                  value={puntosTexto}
                  onChange={(e) => setPuntosTexto(e.target.value)}
                  placeholder={EJEMPLO_PUNTOS}
                  aria-invalid={errorPuntos ? true : undefined}
                  aria-describedby="bloqueo-puntos-ayuda"
                  className="tabular-nums"
                />
                <span id="bloqueo-puntos-ayuda" className={`text-body-sm ${errorPuntos ? 'text-critical-600' : 'text-neutral-600'}`}>
                  {errorPuntos ?? `x1,y1,x2,y2,… en km, con tramos horizontales o verticales. Ej.: ${EJEMPLO_PUNTOS}.`}
                </span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-body-sm text-neutral-700">Desde</span>
                  <Entrada type="datetime-local" value={desdeTexto} onChange={(e) => setDesdeTexto(e.target.value)} className="px-2 tabular-nums" />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-medium text-body-sm text-neutral-700">Hasta</span>
                  <Entrada
                    type="datetime-local"
                    value={hastaTexto}
                    min={aValorFechaHora(datos.reloj)}
                    onChange={(e) => setHastaTexto(e.target.value)}
                    aria-invalid={errorVigencia ? true : undefined}
                    className="px-2 tabular-nums"
                  />
                </label>
              </div>
              {errorVigencia ? (
                <span className="text-body-sm text-critical-600">{errorVigencia}</span>
              ) : (
                <span className="text-body-sm text-neutral-600">Si el inicio ya pasó, el bloqueo rige desde ahora.</span>
              )}
            </div>
          ) : (
            <div id="bloqueo-panel-archivo" role="tabpanel" className="flex flex-col gap-1.5">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-body-sm text-neutral-700">Archivo de bloqueos (.txt)</span>
                <input
                  ref={primerCampo}
                  type="file"
                  accept=".txt,text/plain"
                  onChange={(e) => {
                    setArchivo(e.target.files?.[0] ?? null);
                    setError(null);
                    setErroresArchivo([]);
                  }}
                  className="text-body-sm file:mr-3 file:rounded-control file:border file:border-neutral-200 file:bg-neutral-50 file:px-2.5 file:py-1 file:text-body-sm"
                />
              </label>
              <span className="text-body-sm text-neutral-600">
                Formato del curso, una línea por bloqueo: <span className="font-mono">{EJEMPLO_LINEA}</span>. Los días se cuentan desde el
                inicio del mes en curso. Si una línea es inválida no se registra ninguna.
              </span>
            </div>
          )}

          <p className="text-body-sm text-neutral-600">
            Se replanifica en el acto: las unidades en ruta que lo cruzarían lo rodean y los pedidos en cola ya no lo usan.
          </p>
        </div>

        <footer className="px-5 py-3 border-t border-neutral-200 flex flex-col gap-2 shrink-0">
          {error && (
            <Aviso tono="critical" compacto>
              <span role="alert">{error}</span>
              {erroresArchivo.length > 0 && (
                <ul className="mt-1 list-disc pl-4">
                  {erroresArchivo.slice(0, ERRORES_VISIBLES).map((detalle) => (
                    <li key={detalle}>{detalle}</li>
                  ))}
                  {erroresArchivo.length > ERRORES_VISIBLES && <li>y {erroresArchivo.length - ERRORES_VISIBLES} más</li>}
                </ul>
              )}
            </Aviso>
          )}
          <div className="flex items-center gap-2">
            <Boton variante="secundario" onClick={onCerrar} disabled={enviando} className="ml-auto">
              Cancelar
            </Boton>
            <Boton variante="primario" onClick={confirmar} disabled={!listo}>
              {enviando ? 'Registrando…' : 'Registrar bloqueo'}
            </Boton>
          </div>
        </footer>
      </div>
    </div>
  );
};
