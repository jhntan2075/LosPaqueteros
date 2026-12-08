import { useEffect, useState, type RefObject } from 'react';
import type { GridMapHandle } from '../components/map/GridMap';
import type { FiltroPedidos } from '../lib/envios';
import { listaDelFoco, mismoFoco, objetosDelFoco, type FocoOperacion } from '../lib/focoOperacion';
import { fueraDelAlmacen } from '../lib/operacion';
import type { DatosOperacion, EstadoUnidad, PestanaPanel } from '../types/operacion';
import type { NavegacionPanel } from './useNavegacionPanel';

// Lo que el panel de un mapa (Operación y la corrida) hace además de navegar: resaltar un total de Estado y abrir
// su lista filtrada, volver a Estado y seguir una unidad con la cámara.

interface FiltrosDeLista {
  /** Una versión nueva reabre la lista con su filtro. */
  version: number;
  pedidos?: FiltroPedidos;
  flota?: EstadoUnidad;
}

export function usePanelDeTrabajo(datos: DatosOperacion, mapaRef: RefObject<GridMapHandle | null>, nav: NavegacionPanel) {
  // Unidad que la cámara sigue; mover el mapa a mano o cerrar el panel lo cancelan.
  const [siguiendo, setSiguiendo] = useState<string | null>(null);
  // Total resaltado y filtro con el que se abrió su lista.
  const [foco, setFoco] = useState<FocoOperacion | null>(null);
  const [filtros, setFiltros] = useState<FiltrosDeLista>({ version: 0 });
  // La lista se abrió desde un total de Estado: ofrece volver.
  const [desdeEstado, setDesdeEstado] = useState(false);
  const objetos = foco ? objetosDelFoco(datos, foco) : null;

  const cerrarPanel = () => {
    setSiguiendo(null);
    setDesdeEstado(false);
    nav.cerrar();
  };
  /** Segundo clic en lo seleccionado del mapa: también suelta la cámara. */
  const quitarSeleccion = () => {
    setSiguiendo(null);
    nav.quitarSeleccion();
  };
  /** Elegir una pestaña a mano abre su lista sin el filtro de un total anterior. */
  const abrirPestana = (tipo: PestanaPanel) => {
    setDesdeEstado(false);
    setFiltros(({ version }) => ({ version }));
    nav.seleccionar({ tipo } as Parameters<typeof nav.seleccionar>[0]);
  };
  const elegirTotal = (elegido: FocoOperacion) => {
    if (mismoFoco(foco, elegido)) {
      setFoco(null);
      return;
    }
    setFoco(elegido);
    // Los envíos de un almacén se resaltan desde su propia tarjeta: no hay otra lista a la que ir.
    if (elegido.tipo === 'envios') return;
    const lista = listaDelFoco(elegido);
    setFiltros(({ version }) => ({ version: version + 1, [lista.pestana]: lista.filtro }));
    setDesdeEstado(true);
    nav.seleccionar({ tipo: lista.pestana });
  };

  // Seguir una unidad: con cada instantánea la cámara va a su posición; si ya no existe o volvió al almacén, se suelta.
  useEffect(() => {
    if (!siguiendo) return;
    const unidad = datos.flota.find((u) => u.codigo === siguiendo);
    if (!unidad || !fueraDelAlmacen(unidad)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSiguiendo(null);
      return;
    }
    mapaRef.current?.centrarEn(unidad.posicion);
  }, [datos, siguiendo, mapaRef]);

  return {
    siguiendo,
    setSiguiendo,
    foco,
    setFoco,
    objetos,
    /** Sin nada que dibujar, el mapa no se atenúa. */
    focoDelMapa: objetos && objetos.dibujados > 0 ? objetos : null,
    abrirPestana,
    cerrarPanel,
    quitarSeleccion,
    /** Lo que PanelLateral en columna necesita de todo lo anterior. */
    propsDelPanel: {
      foco,
      onElegir: elegirTotal,
      volverAEstado: desdeEstado ? () => abrirPestana('resumen') : undefined,
      filtros,
      siguiendo,
      onSeguir: setSiguiendo,
    },
  };
}
