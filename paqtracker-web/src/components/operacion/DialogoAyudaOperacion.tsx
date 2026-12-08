import React, { useEffect, useRef } from 'react';
import { useCerrarConEscape } from '../../hooks/useCerrarConEscape';
import { useFocoAtrapado } from '../../hooks/useFocoAtrapado';
import { Boton } from '../ui';

// Ayuda de la pantalla Operación: cómo está repartida y qué teclas la mueven. Mismo estilo que
// DialogoConfirmacion; el foco arranca en "Cerrar".

const ATAJOS: { tecla: string; accion: string }[] = [
  { tecla: '/', accion: 'Buscar un pedido, unidad o almacén en el mapa' },
  { tecla: '+', accion: 'Acercar el mapa' },
  { tecla: '−', accion: 'Alejar el mapa' },
  { tecla: '0', accion: 'Ver la malla completa' },
  { tecla: 'Flechas', accion: 'Mover el mapa' },
  { tecla: ']', accion: 'Abrir o cerrar el panel' },
  { tecla: '1 … 5', accion: 'Ir a Resumen, Pedidos, Flota, Almacenes o Eventos' },
  { tecla: 'F', accion: 'Solo mapa (oculta el panel)' },
  { tecla: 'P', accion: 'Pantalla completa (Esc para salir)' },
  { tecla: 'L', accion: 'Abrir o cerrar las capas y la leyenda' },
  { tecla: '?', accion: 'Mostrar esta ayuda' },
  { tecla: 'Esc', accion: 'Cerrar lo de arriba: diálogo, detalle, resaltado' },
  { tecla: 'Ctrl + Z', accion: 'Deshacer la avería recién registrada, mientras se ve el aviso' },
];

interface DialogoAyudaProps {
  onCerrar: () => void;
  atajosActivos: boolean;
  onCambiarAtajos: (activos: boolean) => void;
}

export const DialogoAyudaOperacion: React.FC<DialogoAyudaProps> = ({ onCerrar, atajosActivos, onCambiarAtajos }) => {
  const dialogo = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  useCerrarConEscape(true, onCerrar);
  useFocoAtrapado(dialogo);
  useEffect(() => {
    cerrarRef.current?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-velo/40 p-4">
      <div
        ref={dialogo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-ayuda-operacion-titulo"
        className="flex max-h-full w-full max-w-md flex-col gap-3 overflow-y-auto rounded-card border border-neutral-200 bg-superficie p-5 shadow-overlay"
      >
        <h2 id="dialogo-ayuda-operacion-titulo" className="text-title text-neutral-900">
          Ayuda · Operación
        </h2>
        <dl className="flex flex-col gap-1 text-body text-neutral-700">
          {[
            ['Mapa · dónde.', 'La ciudad de 70 × 50 km; llena el espacio libre sin deformarse.'],
            ['Barra · cuánto.', 'Cada pestaña muestra su cifra aunque el panel esté cerrado.'],
            ['Estado.', 'Totales y lo que requiere atención. Al pulsar un total se abre su lista y se resalta en el mapa.'],
            ['Pedidos, Flota, Almacenes y Eventos · cuál.', 'Al elegir uno se abre su detalle y se ubica en el mapa.'],
          ].map(([zona, texto]) => (
            <div key={zona}>
              <dt className="inline font-semibold">{zona}</dt> <dd className="inline">{texto}</dd>
            </div>
          ))}
        </dl>
        <label className="flex min-h-6 items-center gap-2 text-body-sm text-neutral-900">
          <input type="checkbox" checked={atajosActivos} onChange={(e) => onCambiarAtajos(e.target.checked)} />
          Atajos de teclado
        </label>
        <p className="-mt-2 text-body-sm text-neutral-600">Al desactivarlos, Esc sigue funcionando.</p>
        <table className="w-full text-body-sm">
          <caption className="sr-only">Atajos de teclado</caption>
          <thead>
            <tr className="border-b border-neutral-200 text-left text-neutral-600">
              <th scope="col" className="py-1.5 pr-3 font-medium">
                Tecla
              </th>
              <th scope="col" className="py-1.5 font-medium">
                Acción
              </th>
            </tr>
          </thead>
          <tbody>
            {ATAJOS.map(({ tecla, accion }) => (
              <tr key={tecla} className="border-b border-neutral-100 last:border-b-0">
                <td className="py-1.5 pr-3 align-top">
                  <kbd className="rounded-control border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 font-sans tabular-nums text-neutral-900">{tecla}</kbd>
                </td>
                <td className="py-1.5 text-neutral-700">{accion}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-1 flex justify-end">
          <Boton ref={cerrarRef} variante="secundario" onClick={onCerrar}>
            Cerrar
          </Boton>
        </div>
      </div>
    </div>
  );
};
