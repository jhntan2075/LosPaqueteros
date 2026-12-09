import React, { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import { coincidenciaExacta, filtrarOpciones, type OpcionBusqueda } from '../../lib/busquedaMapa';

interface BuscadorMapaProps {
  opciones: OpcionBusqueda[];
  /** Se llama con la opción elegida (por clic, por Enter sobre una sugerencia o por coincidencia exacta). */
  onElegir: (opcion: OpcionBusqueda) => void;
  /** Para enfocar el campo desde fuera (atajos de teclado). */
  refEntrada?: React.Ref<HTMLInputElement>;
  /**
   * Ancho de la píldora. 'compacto' deja solo la lupa, para no tapar el mapa: se abre al pasar el mouse (como el
   * buscador del cliente de Lliclla) o al recibir el foco (clic, Tab o atajo "/"), y queda abierta mientras tenga texto.
   */
  tamano?: 'completo' | 'compacto';
}

const ANCHO_PILDORA = {
  completo: 'w-44 px-3',
  compacto:
    'w-11 px-3.5 hover:w-44 hover:px-3 focus-within:w-44 focus-within:px-3 cursor-text motion-safe:transition-[width,padding] motion-safe:duration-200 ease-out',
};

/** El campo de la píldora compacta: oculto hasta que la píldora se abre. */
const CAMPO_COMPACTO =
  'w-0 opacity-0 group-hover:w-full group-hover:opacity-100 group-focus-within:w-full group-focus-within:opacity-100 motion-safe:transition-opacity motion-safe:duration-200';

const ESTILO_PILDORA = 'h-8 bg-superficie shadow-xs rounded-full border border-neutral-200 flex items-center';

/**
 * Buscador de pedidos, unidades y almacenes del mapa, con sugerencias. Sigue el patrón combobox de WAI-ARIA:
 * las flechas recorren las sugerencias, Enter elige la activa (sin activa, busca la coincidencia exacta de lo
 * escrito) y Esc las cierra.
 */
export const BuscadorMapa: React.FC<BuscadorMapaProps> = ({ opciones, onElegir, refEntrada, tamano = 'completo' }) => {
  const idBase = useId();
  const idLista = `${idBase}-sugerencias`;
  const idOpcion = (indice: number) => `${idBase}-opcion-${indice}`;

  const [termino, setTermino] = useState('');
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(-1);
  // Se enviaron las letras sin que nombren nada exacto: se avisa aunque haya sugerencias parciales.
  const [sinCoincidencia, setSinCoincidencia] = useState(false);

  const sugerencias = filtrarOpciones(opciones, termino);
  const hayTermino = termino.trim() !== '';
  const sinResultados = hayTermino && (sugerencias.length === 0 || sinCoincidencia);
  const listaAbierta = abierta && sugerencias.length > 0 && !sinCoincidencia;
  // Con algo escrito no se vuelve a cerrar al quitar el mouse: lo escrito queda a la vista.
  const plegable = tamano === 'compacto' && termino === '';
  const opcionActiva = listaAbierta && activa >= 0 && activa < sugerencias.length ? activa : -1;

  // aria-activedescendant no desplaza la lista: la opción activa se lleva a la vista al recorrerla con el teclado.
  useEffect(() => {
    if (opcionActiva >= 0) document.getElementById(`${idBase}-opcion-${opcionActiva}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [opcionActiva, idBase]);

  const elegir = (opcion: OpcionBusqueda) => {
    onElegir(opcion);
    setTermino('');
    setAbierta(false);
    setActiva(-1);
    setSinCoincidencia(false);
  };

  const enviar = (evento: React.FormEvent) => {
    evento.preventDefault();
    const exacta = coincidenciaExacta(opciones, termino);
    if (exacta) elegir(exacta);
    else setSinCoincidencia(true);
  };

  const alPresionarTecla = (evento: React.KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      if (sugerencias.length === 0) return;
      evento.preventDefault();
      const baja = evento.key === 'ArrowDown';
      setAbierta(true);
      setSinCoincidencia(false);
      setActiva(baja ? (opcionActiva + 1) % sugerencias.length : opcionActiva <= 0 ? sugerencias.length - 1 : opcionActiva - 1);
    } else if (evento.key === 'Enter' && opcionActiva >= 0) {
      evento.preventDefault();
      elegir(sugerencias[opcionActiva]);
    } else if (evento.key === 'Escape' && listaAbierta) {
      evento.preventDefault();
      setAbierta(false);
      setActiva(-1);
    }
  };

  return (
    <form
      onSubmit={enviar}
      className={`group ${ESTILO_PILDORA} relative gap-2 focus-within:ring-2 focus-within:ring-primary-600 ${ANCHO_PILDORA[plegable ? 'compacto' : 'completo']}`}
      role="search"
      data-sin-zoom
      data-plegable={plegable || undefined}
      title={tamano === 'compacto' ? 'Buscar en el mapa (/)' : 'Busca un pedido, una unidad o un almacén'}
      // En compacto, un clic sobre la lupa lleva el foco al campo y lo abre.
      onClick={(e) => e.currentTarget.querySelector('input')?.focus()}
    >
      <Search className="size-3.5 text-neutral-600 shrink-0" aria-hidden="true" />
      <input
        ref={refEntrada}
        type="search"
        role="combobox"
        placeholder="Buscar en el mapa"
        aria-label="Buscar pedido o unidad en el mapa"
        aria-expanded={listaAbierta}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={opcionActiva >= 0 ? idOpcion(opcionActiva) : undefined}
        autoComplete="off"
        value={termino}
        onChange={(e) => {
          setTermino(e.target.value);
          setAbierta(true);
          setActiva(-1);
          setSinCoincidencia(false);
        }}
        onBlur={() => setAbierta(false)}
        onKeyDown={alPresionarTecla}
        className={`w-full min-w-0 text-body-sm font-sans bg-transparent focus:outline-none ${
          sinResultados ? 'text-critical-600' : 'text-neutral-900'
        } placeholder-neutral-400 ${plegable ? CAMPO_COMPACTO : ''}`}
      />
      <span role="status" className="absolute left-0 top-9 whitespace-nowrap">
        {sinResultados && (
          <span className="block bg-superficie border border-critical-600/25 rounded-control px-2 py-1 font-sans text-body-sm text-critical-600 shadow-xs">
            No hay pedidos, unidades ni almacenes en el mapa con «{termino.trim()}». Prueba con un código como A-01 o #1001.
          </span>
        )}
      </span>
      <ul
        id={idLista}
        role="listbox"
        aria-label="Sugerencias del mapa"
        hidden={!listaAbierta}
        data-sin-zoom
        className="absolute left-0 top-9 z-20 w-72 max-h-72 overflow-y-auto bg-superficie border border-neutral-200 rounded-card shadow-overlay py-1"
      >
        {listaAbierta &&
          sugerencias.map((opcion, indice) => (
            <li
              key={`${opcion.tipo}:${opcion.codigo}`}
              id={idOpcion(indice)}
              role="option"
              aria-selected={indice === opcionActiva}
              // mousedown (no click) para elegir antes de que el campo pierda el foco y cierre la lista.
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(opcion);
              }}
              className={`flex flex-col px-3 py-1.5 cursor-pointer font-sans ${indice === opcionActiva ? 'bg-neutral-100' : 'hover:bg-neutral-50'}`}
            >
              <span className="text-body-sm font-medium text-neutral-900">{opcion.etiqueta}</span>
              <span className="text-body-sm text-neutral-600">{opcion.detalle}</span>
            </li>
          ))}
      </ul>
    </form>
  );
};
