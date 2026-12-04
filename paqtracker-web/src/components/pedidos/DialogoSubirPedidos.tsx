import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';
import { useFocoAtrapado } from '../../hooks/useFocoAtrapado';
import { subirPedidosDiaADia } from '../../services/servicioPedidos';
import type { RegistroPedidosArchivoApi } from '../../types/api';
import { Aviso, Boton } from '../ui';

// Pedidos por archivo en el día a día (ronda 2 de la prueba del curso). Todos entran con la hora actual del reloj
// —la marca de tiempo de cada línea se ignora— y el planificador corre una sola vez para todo el archivo.

/** Errores del archivo que se listan; el resto se resume. */
const ERRORES_VISIBLES = 5;
const EJEMPLO_LINEA = '01d00h24m:1,47,c-101,70,4';

interface DialogoSubirPedidosProps {
  onCerrar: () => void;
  onRegistrados: (respuesta: RegistroPedidosArchivoApi) => void;
}

export const DialogoSubirPedidos: React.FC<DialogoSubirPedidosProps> = ({ onCerrar, onRegistrados }) => {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [erroresArchivo, setErroresArchivo] = useState<string[]>([]);
  const dialogo = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  useCerrarConEscape(!enviando, onCerrar);
  useFocoAtrapado(dialogo);
  useEffect(() => {
    campo.current?.focus();
  }, []);

  const confirmar = async () => {
    if (!archivo) return;
    setEnviando(true);
    setError(null);
    setErroresArchivo([]);
    try {
      const respuesta = await subirPedidosDiaADia(archivo);
      if (respuesta.errores.length === 0) {
        onRegistrados(respuesta);
        return;
      }
      setErroresArchivo(respuesta.errores);
      setError('El archivo tiene líneas inválidas: no se registró ningún pedido.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir el archivo. Inténtalo de nuevo.');
    }
    setEnviando(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4" data-sin-zoom>
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="subir-pedidos-titulo"
        className="bg-superficie rounded-card shadow-overlay border border-neutral-200 w-full max-w-[480px] flex flex-col max-h-full"
      >
        <header className="h-12 px-5 flex items-center border-b border-neutral-200 shrink-0">
          <h2 id="subir-pedidos-titulo" className="text-title text-neutral-900">
            Subir pedidos desde archivo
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

        <div className="px-5 py-4 flex flex-col gap-3 overflow-y-auto text-body">
          <label className="flex flex-col gap-1.5">
            <span className="font-medium text-body-sm text-neutral-700">Archivo de pedidos (.txt)</span>
            <input
              ref={campo}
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
          <p className="text-body-sm text-neutral-600">
            Formato del curso, una línea por pedido: <span className="font-mono">{EJEMPLO_LINEA}</span> (día y hora, destino x,y,
            cliente, paquetes, plazo en horas).
          </p>
          <p className="text-body-sm text-neutral-600">
            Todos entran con la hora actual: la marca de tiempo de cada línea se ignora. Se replanifica una sola vez para todo el
            archivo. Si una línea es inválida no se registra ninguna.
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
            <Boton variante="primario" onClick={confirmar} disabled={!archivo || enviando}>
              {enviando ? 'Registrando…' : 'Registrar pedidos'}
            </Boton>
          </div>
        </footer>
      </div>
    </div>
  );
};
