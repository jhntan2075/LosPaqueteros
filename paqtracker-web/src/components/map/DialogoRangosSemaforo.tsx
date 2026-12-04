import React, { useEffect, useRef, useState } from 'react';
import { RANGOS_POR_DEFECTO, validarRangos } from '../../config/rangosSemaforo';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';
import { useFocoAtrapado } from '../../hooks/useFocoAtrapado';
import { useGuardarRangosSemaforo, useRangosGlobales } from '../../hooks/useRangosSemaforo';
import { Aviso, Boton } from '../ui';
import { EditorRangosSemaforo } from '../semaforo/EditorRangosSemaforo';
import { useFormularioRangos } from '../semaforo/formularioRangos';

// Configuración de los rangos GLOBALES del semáforo (punto 6 de la evaluación). El operador los escribe en
// porcentaje; la API los guarda como fracciones y, al aceptarlos, rigen de inmediato en el día a día y en las
// simulaciones que se creen desde entonces, sin reiniciar. Una simulación ya creada conserva los suyos.

interface DialogoRangosSemaforoProps {
  onCerrar: () => void;
}

/** Se monta solo mientras está abierto, para tomar el foco al abrir y devolverlo al cerrar. */
export const DialogoRangosSemaforo: React.FC<DialogoRangosSemaforoProps> = ({ onCerrar }) => {
  const vigentes = useRangosGlobales();
  const { guardar, enCurso, error } = useGuardarRangosSemaforo();
  const { formulario, rangos, cambiar, reemplazar } = useFormularioRangos(vigentes);
  const [intentado, setIntentado] = useState(false);
  const dialogo = useRef<HTMLFormElement>(null);
  const primerCampo = useRef<HTMLInputElement>(null);
  useCerrarConEscape(!enCurso, onCerrar);
  useFocoAtrapado(dialogo);
  useEffect(() => {
    primerCampo.current?.focus();
  }, []);

  const mensajes = validarRangos(rangos);
  const mostrarErrores = intentado && mensajes.length > 0;

  const manejarEnvio = async (evento: React.FormEvent) => {
    evento.preventDefault();
    setIntentado(true);
    if (mensajes.length > 0) return;
    if (await guardar(rangos)) onCerrar();
  };

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-center justify-center p-4">
      <form
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-rangos-titulo"
        onSubmit={manejarEnvio}
        noValidate
        className="bg-superficie rounded-card shadow-overlay border border-neutral-200 w-full max-w-[520px] max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-3 font-sans"
      >
        <div>
          <h2 id="dialogo-rangos-titulo" className="text-title text-neutral-900">
            Rangos del semáforo
          </h2>
          <p className="text-body-sm text-neutral-600">
            En porcentaje. Se guardan en el servidor y rigen de inmediato en el día a día y en las simulaciones nuevas. Las
            simulaciones ya creadas conservan los suyos.
          </p>
        </div>

        <EditorRangosSemaforo idBase="global" formulario={formulario} rangos={rangos} onCambiar={cambiar} primerCampo={primerCampo} />

        {mostrarErrores && (
          <Aviso tono="critical" role="alert">
            <ul className="list-none">
              {mensajes.map((mensaje) => (
                <li key={mensaje}>{mensaje}</li>
              ))}
            </ul>
          </Aviso>
        )}
        {error && (
          <Aviso tono="critical" role="alert">
            {error}
          </Aviso>
        )}

        <div className="mt-1 flex flex-wrap justify-between gap-2">
          <Boton variante="fantasma" onClick={() => reemplazar(RANGOS_POR_DEFECTO)} disabled={enCurso} className="underline">
            Valores por defecto
          </Boton>
          <div className="flex gap-2">
            <Boton variante="secundario" onClick={onCerrar} disabled={enCurso}>
              Cancelar
            </Boton>
            <Boton variante="primario" type="submit" cargando={enCurso} textoCargando="Guardando…">
              Guardar rangos
            </Boton>
          </div>
        </div>
      </form>
    </div>
  );
};
