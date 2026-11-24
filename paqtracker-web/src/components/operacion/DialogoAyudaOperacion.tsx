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
  { tecla: '[', accion: 'Abrir o cerrar el estado de la operación' },
  { tecla: ']', accion: 'Abrir o cerrar el panel de flota, pedidos, almacenes y bitácora' },
  { tecla: 'F', accion: 'Modo enfoque: solo el mapa' },
  { tecla: 'L', accion: 'Abrir o cerrar las capas y la leyenda' },
  { tecla: '?', accion: 'Mostrar esta ayuda' },
  { tecla: 'Esc', accion: 'Cerrar lo que esté abierto o quitar la selección' },
];

export const DialogoAyudaOperacion: React.FC<{ onCerrar: () => void }> = ({ onCerrar }) => {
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
        <p className="text-body text-neutral-700">
          Arriba, el pulso del día: ocupación, resultados y reporte de cierre. A la izquierda, el estado de la operación con sus recursos y lo que
          requiere atención. En el centro, el mapa. A la derecha, el panel con flota, pedidos, almacenes y bitácora.
        </p>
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
