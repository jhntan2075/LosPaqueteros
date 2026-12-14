import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ContextoAvisos, ContextoRanuraAvisos, type Aviso } from '../../hooks/useAvisos';
import { createPortal } from 'react-dom';
import { useCierreAutomatico } from '../../hooks/useCierreAutomatico';
import { useRaizDeVentanas } from '../../hooks/useRaizDeVentanas';
import { BotonCerrar } from '../ui/BotonCerrar';

// Aviso no bloqueante (snackbar) para confirmar una acción que tuvo efecto: aparece arriba al centro, bajo la barra superior (o, sobre un
// mapa, arriba en su columna de avisos, ver ContextoRanuraAvisos) y se anuncia
// a los lectores de pantalla. Dura 7 s (12 s si trae una acción, como «Deshacer»); con el puntero o el foco encima
// no se va; un error no se cierra solo. Uno a la vez: el nuevo reemplaza al anterior, salvo que el anterior espere
// una acción y el nuevo sea una confirmación: entonces hace cola para no perder el «Deshacer». Con
// `accion.conAtajo`, Ctrl+Z (⌘Z) la ejecuta sin salir del teclado: el aviso está al final del orden de tabulación.

const DURACION_MS = 7000;
const DURACION_CON_ACCION_MS = 12_000;
const MAX_COLA = 3;
const SALIDA_MS = 150;

/** Con «reducir movimiento» (o sin `matchMedia`, como en las pruebas) el aviso se quita sin animar ni esperar. */
const sinMovimiento = () => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Ctrl+Z sobre un campo de texto deshace lo escrito: ahí no se toca. */
const esEditable = (destino: EventTarget | null) =>
  destino instanceof HTMLElement && (destino.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(destino.tagName));

type AvisoConId = Aviso & { id: number };
interface Estado {
  actual: AvisoConId | null;
  cola: AvisoConId[];
}

/** El ícono va en un círculo del tono: su contraste con el círculo no depende de si el snackbar es oscuro o claro. */
const Marca: React.FC<{ error: boolean }> = ({ error }) => (
  <span
    aria-hidden="true"
    className={`flex size-6 shrink-0 items-center justify-center rounded-full ${error ? 'bg-critical-50 text-critical-700' : 'bg-ok-50 text-ok-700'}`}
  >
    {error ? <AlertTriangle className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
  </span>
);

const Snackbar: React.FC<{ aviso: AvisoConId; onCerrar: () => void }> = ({ aviso, onCerrar }) => {
  const error = aviso.tipo === 'error';
  const duracionMs = error ? null : aviso.accion ? DURACION_CON_ACCION_MS : DURACION_MS;
  // Cerrar = bajar y desvanecerse (150 ms) y recién entonces quitarlo; así no desaparece de golpe.
  const [saliendo, setSaliendo] = useState(false);
  const cerrar = useCallback(() => setSaliendo(true), []);
  useEffect(() => {
    if (!saliendo) return undefined;
    if (sinMovimiento()) {
      onCerrar();
      return undefined;
    }
    const temporizador = setTimeout(onCerrar, SALIDA_MS);
    return () => clearTimeout(temporizador);
  }, [saliendo, onCerrar]);
  const { propsRetener } = useCierreAutomatico({ duracionMs: saliendo ? null : duracionMs, alVencer: cerrar });

  const accion = aviso.accion;
  const hacer = useRef<() => void>(() => {});
  useEffect(() => {
    hacer.current = () => {
      if (saliendo) return;
      accion?.alHacer();
      cerrar();
    };
  });
  const conAtajo = Boolean(accion?.conAtajo);
  useEffect(() => {
    if (!conAtajo) return undefined;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.defaultPrevented || esEditable(e.target)) return;
      e.preventDefault();
      hacer.current();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [conAtajo]);

  return (
    <div
      {...propsRetener}
      className={`pointer-events-auto flex max-w-[calc(100vw-32px)] items-center gap-3 rounded-control bg-inverso py-2 pl-3 pr-1.5 text-body text-sobre-inverso shadow-overlay ${saliendo ? 'motion-safe:animate-bajar' : 'motion-safe:animate-subir'}`}
    >
      <Marca error={error} />
      <span>{aviso.texto}</span>
      {accion && (
        <button
          type="button"
          onClick={() => hacer.current()}
          title={conAtajo ? `${accion.etiqueta} (Ctrl+Z)` : undefined}
          className="whitespace-nowrap font-semibold text-primary-100 hover:text-sobre-inverso"
        >
          {accion.etiqueta}
        </button>
      )}
      <BotonCerrar etiqueta="Cerrar aviso" tono="inverso" onClick={cerrar} />
    </div>
  );
};

export const ProveedorAvisos: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [{ actual }, setEstado] = useState<Estado>({ actual: null, cola: [] });
  const siguienteId = useRef(0);
  const mostrar = useCallback((nuevo: Aviso) => {
    const conId = { ...nuevo, id: ++siguienteId.current };
    setEstado((previo) =>
      previo.actual?.accion && nuevo.tipo !== 'error'
        ? { actual: previo.actual, cola: [...previo.cola, conId].slice(-MAX_COLA) }
        : { actual: conId, cola: [] },
    );
  }, []);
  const cerrar = useCallback(() => setEstado((previo) => ({ actual: previo.cola[0] ?? null, cola: previo.cola.slice(1) })), []);
  const error = actual?.tipo === 'error';
  // En pantalla completa el aviso se monta dentro del módulo ampliado: fuera de él no se vería.
  const raiz = useRaizDeVentanas();
  // Una vista con columna de avisos (el mapa) registra su ranura: el aviso se apila ahí, arriba, con las tarjetas.
  const [ranura, setRanura] = useState<HTMLElement | null>(null);

  // Dos regiones fijas: una confirmación se anuncia con calma; un error, de inmediato.
  const regiones = (
    <>
      <div role="status" aria-live="polite">
        {actual && !error && <Snackbar key={actual.id} aviso={actual} onCerrar={cerrar} />}
      </div>
      <div role="alert">{actual && error && <Snackbar key={actual.id} aviso={actual} onCerrar={cerrar} />}</div>
    </>
  );

  return (
    <ContextoAvisos.Provider value={mostrar}>
      <ContextoRanuraAvisos.Provider value={setRanura}>
        {children}
        {ranura
          ? createPortal(regiones, ranura)
          : // Sin columna de avisos: arriba al centro, bajo la barra superior de la pantalla, igual que sobre el mapa.
            createPortal(
              <div
                data-avisos-arriba
                className="pointer-events-none fixed top-16 left-1/2 z-50 w-max max-w-[calc(100vw-32px)] -translate-x-1/2"
              >
                {regiones}
              </div>,
              raiz,
            )}
      </ContextoRanuraAvisos.Provider>
    </ContextoAvisos.Provider>
  );
};
