// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAverias } from '../../hooks/useAverias';
import { ContextoAvisos } from '../../hooks/useAvisos';
import { CONSULTA_CELULAR, CONSULTA_PANELES_FLOTANTES } from '../../hooks/useConsultaMedios';
import { ContextoDatosOperacion } from '../../hooks/useDatosOperacion';
import { averiasFalsas, datosRubrica, objetoMapa, prepararEntornoMapa } from '../../test/rubrica/escenario';
import type { DatosOperacion, SubvistaOperacion } from '../../types/operacion';
import { semanticos } from '../../../tailwind.config.js';
import { ModuloOperacion } from './ModuloOperacion';

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Props = Partial<React.ComponentProps<typeof ModuloOperacion>>;
interface Opciones {
  datos?: DatosOperacion;
  subvista?: SubvistaOperacion;
  props?: Props;
}

/** Operación como en App: la subvista (la URL) vive afuera; `actualizar` cambia datos o propiedades. */
function montar(opciones: Opciones = {}) {
  const cambios: SubvistaOperacion[] = [];
  const Pantalla = ({ datos, props }: { datos: DatosOperacion; props?: Props }) => {
    const [subvista, setSubvista] = useState<SubvistaOperacion>(opciones.subvista ?? 'vivo');
    return (
      <ContextoDatosOperacion.Provider value={datos}>
        <ContextoAverias.Provider value={averiasFalsas()}>
          <ContextoAvisos.Provider value={() => {}}>
            <ModuloOperacion
              subvista={subvista}
              onCambiarSubvista={(nueva) => {
                cambios.push(nueva);
                setSubvista(nueva);
              }}
              {...props}
            />
          </ContextoAvisos.Provider>
        </ContextoAverias.Provider>
      </ContextoDatosOperacion.Provider>
    );
  };
  const datos = opciones.datos ?? datosRubrica();
  const resultado = render(<Pantalla datos={datos} props={opciones.props} />);
  return {
    ...resultado,
    cambios,
    actualizar: (nuevos: DatosOperacion = datos, props: Props | undefined = opciones.props) =>
      resultado.rerender(<Pantalla datos={nuevos} props={props} />),
  };
}

const panel = () => screen.queryByRole('complementary', { name: 'Panel de la operación' });
const tecla = (key: string) => fireEvent.keyDown(window, { key });
const pestana = (nombre: string) => screen.getByRole('tab', { name: new RegExp(`^${nombre}`) });
const abrirEstado = () => fireEvent.click(pestana('Resumen'));
const total = (etiqueta: string) => within(panel()!).getByRole('button', { name: new RegExp(`^${etiqueta}:`) });
const resaltado = () => screen.queryByRole('button', { name: 'Quitar resaltado' });
const volverAEstado = () => screen.getByRole('button', { name: 'Volver a Resumen' });
const ocultar = () => screen.getByRole('button', { name: 'Ocultar panel' });
const mapaZona = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-zona="mapa"]')!;
const pantallaAngosta = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta === CONSULTA_PANELES_FLOTANTES,
    addEventListener() {},
    removeEventListener() {},
  }));
const celular = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta === CONSULTA_CELULAR || consulta === CONSULTA_PANELES_FLOTANTES,
    addEventListener() {},
    removeEventListener() {},
  }));

describe('Operación · distribución: mapa y un solo panel', () => {
  it('arranca cerrado, con la barra de cinco pestañas y la ocupación a la vista', () => {
    const { container } = montar();
    expect(panel()).toBeNull();
    expect(container.querySelector('[data-zona="estado"]')).toBeNull();
    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('vertical');
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(pestana('Flota').getAttribute('aria-label')).toContain('78 %');
    expect(pestana('Almacenes').getAttribute('aria-label')).toContain('25 %');
  });
  it('el área es un contenedor de tamaño: el ancho del panel se calcula sobre ella', () => {
    const { container } = montar();
    expect(container.querySelector('[data-area]')!.className).toContain('[container-type:size]');
  });
  it('cerrado, el mapa llena el área y la barra flota centrada a la derecha', () => {
    const { container } = montar();
    expect(mapaZona(container).className).toContain('w-full');
    const rielFlotante = screen.getByRole('tablist').parentElement!;
    for (const clase of ['right-3', 'top-1/2', '-translate-y-1/2', 'w-[84px]', 'rounded-card', 'shadow-xs', 'border-primary-600/30']) {
      expect(rielFlotante.className, clase).toContain(clase);
    }
    expect(container.querySelector('[aria-roledescription="mapa"]')!.className).toContain('bg-margen-mapa');
    // El margen continúa el marco del mapa y es el color de página de las demás pantallas (`superficie`) en los dos temas.
    expect(semanticos.claro['margen-mapa']).toBe(semanticos.claro['fuera-mapa']);
    expect(semanticos.claro['margen-mapa']).toBe(semanticos.claro.superficie);
    expect(semanticos.oscuro['margen-mapa']).toBe(semanticos.oscuro.superficie);
  });
  it('abierto, el panel flota con márgenes uniformes y lleva las cinco pestañas arriba', () => {
    montar();
    abrirEstado();
    const card = panel()!.parentElement!;
    const marco = card.parentElement!;
    for (const clase of ['rounded-card', 'shadow-xs', 'border-primary-600/30', 'overflow-hidden']) {
      expect(card.className, clase).toContain(clase);
    }
    for (const clase of ['absolute', 'inset-y-3', 'right-3']) {
      expect(marco.className, clase).toContain(clase);
    }
    expect(screen.getByRole('tablist', { name: 'Paneles del mapa' }).getAttribute('aria-orientation')).toBe('horizontal');
  });
  it('se cierra con la lengüeta externa o pulsando de nuevo la pestaña activa en su vista raíz', () => {
    montar();
    tecla('3');
    expect(within(panel()!).getByRole('heading', { name: 'Flota' }).className).toContain('sr-only');
    expect(screen.queryByRole('button', { name: 'Cerrar panel' })).toBeNull();
    // Sobrio: lengüeta externa pegada arriba a la izquierda sin quitar ancho a las cinco pestañas.
    expect(ocultar().textContent).toBe('');
    expect(ocultar().getAttribute('title')).toBe('Ocultar panel ( ] )');
    expect(ocultar().querySelectorAll('svg')).toHaveLength(1);
    expect(ocultar().getAttribute('data-lengueta')).toBe('derecho');
    expect(ocultar().className).toContain('right-full');
    expect(ocultar().className).toContain('top-12');
    for (const clase of ['h-11', 'w-6', 'rounded-l-control', 'border-primary-600/30', 'bg-superficie', 'shadow-xs']) {
      expect(ocultar().className.split(' '), clase).toContain(clase);
    }
    expect(ocultar().closest('[role="tablist"]')).toBeNull();
    fireEvent.click(ocultar());
    expect(panel()).toBeNull();

    // Pulsar la pestaña activa en vista raíz repliega el panel; desde un detalle vuelve a la lista.
    abrirEstado();
    expect(panel()).toBeTruthy();
    abrirEstado();
    expect(panel()).toBeNull();

    cleanup();
    montar({ props: { pedidoAEnfocar: '#1001' } });
    expect(within(panel()!).getByRole('heading', { name: /#1001/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cerrar panel' })).toBeNull();
    expect(ocultar()).toBeTruthy();
    abrirEstado();
    expect(panel()).toBeTruthy();
    expect(within(panel()!).queryByRole('heading', { name: /#1001/ })).toBeNull();
  });
  it('en pantalla angosta conserva el panel flotante y la lengüeta externa', () => {
    pantallaAngosta();
    const { container } = montar();
    abrirEstado();
    expect(mapaZona(container).className).toContain('w-full');
    expect(ocultar().getAttribute('data-lengueta')).toBe('derecho');
    const marco = panel()!.parentElement!.parentElement!;
    expect(marco.className).toContain('absolute');
    expect(marco.className).toContain('inset-y-3');
  });
  it('] abre y cierra el panel, F deja solo el mapa y 1–5 eligen pestaña; [ ya no hace nada', () => {
    const { cambios } = montar();
    tecla('[');
    expect(panel()).toBeNull();
    tecla(']');
    expect(panel()).toBeTruthy();
    tecla('f');
    expect(panel()).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    tecla('f');
    expect(panel()).toBeTruthy();
    ['resumen', 'pedidos', 'flota', 'almacenes', 'bitacora'].forEach((nombre, i) => {
      tecla(String(i + 1));
      expect(cambios.at(-1)).toBe(nombre);
    });
  });
  it('con la pantalla oculta (visible=false) los atajos no actúan', () => {
    montar({ props: { visible: false } });
    tecla(']');
    tecla('1');
    expect(panel()).toBeNull();
  });
});

describe('Operación · enlaces y navegación', () => {
  it('?panel=resumen abre Resumen', () => {
    montar({ subvista: 'resumen' });
    expect(pestana('Resumen').getAttribute('aria-selected')).toBe('true');
    expect(within(panel()!).getByRole('region', { name: 'Averías activas' })).toBeTruthy();
  });
  it('?panel=incidencias (enlaces viejos) abre Resumen y corrige la URL', () => {
    const { cambios } = montar({ subvista: 'incidencias' });
    expect(pestana('Resumen').getAttribute('aria-selected')).toBe('true');
    expect(cambios).toContain('resumen');
  });
  it('?panel=bitacora abre Eventos', () => {
    montar({ subvista: 'bitacora' });
    expect(pestana('Eventos').getAttribute('aria-selected')).toBe('true');
  });
  it('pedidoAEnfocar abre el detalle del pedido', () => {
    montar({ props: { pedidoAEnfocar: '#1001' } });
    expect(within(panel()!).getByRole('heading', { name: /#1001/ })).toBeTruthy();
  });
  it('al volver a montar arranca cerrado aunque se haya dejado abierto', () => {
    montar();
    abrirEstado();
    cleanup();
    montar();
    expect(panel()).toBeNull();
  });
  it('al ocultar y mostrar la pantalla (visible) conserva lo abierto', () => {
    const { actualizar } = montar({ props: { visible: true } });
    abrirEstado();
    actualizar(undefined, { visible: false });
    actualizar(undefined, { visible: true });
    expect(panel()).toBeTruthy();
  });
});

describe('Operación · resaltar un total', () => {
  const conCriticosFiltrados = () => screen.getByRole('status', { name: 'Filtros activos' }).textContent;

  it('pulsar Críticos abre Pedidos filtrado y resalta; se vuelve a Resumen y pulsarlo otra vez quita el resaltado', () => {
    const { container } = montar();
    abrirEstado();
    fireEvent.click(total('Urgentes'));
    expect(pestana('Pedidos').getAttribute('aria-selected')).toBe('true');
    expect(conCriticosFiltrados()).toBe('Urgentes');
    expect(screen.getByText('Resaltado: 1 pedido urgente')).toBeTruthy();
    expect(objetoMapa(container, 'vehiculo:A-01')!.getAttribute('opacity')).toBe('0.2');
    expect(objetoMapa(container, 'vehiculo:M-01')!.getAttribute('opacity')).toBeNull();
    fireEvent.click(volverAEstado());
    expect(total('Urgentes').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(total('Urgentes'));
    expect(resaltado()).toBeNull();
    expect(objetoMapa(container, 'vehiculo:A-01')!.getAttribute('opacity')).toBeNull();
  });
  it('elegir una pestaña a mano no ofrece volver a Estado', () => {
    montar();
    fireEvent.click(pestana('Pedidos'));
    expect(screen.queryByRole('button', { name: 'Volver a Resumen' })).toBeNull();
  });
  it('un total resaltado se recalcula con otra instantánea y Esc lo quita', () => {
    const datos = datosRubrica();
    const { actualizar } = montar({ datos });
    abrirEstado();
    fireEvent.click(total('Urgentes'));
    const sinCriticos = {
      ...datos,
      pedidos: Object.fromEntries(Object.entries(datos.pedidos).map(([c, p]) => [c, { ...p, nivel: 'VERDE' as const }])),
    };
    actualizar(sinCriticos);
    expect(screen.getByText('Resaltado: 0 pedidos urgentes')).toBeTruthy();
    tecla('Escape');
    expect(resaltado()).toBeNull();
  });
  it('si nada del total está en el mapa, no se atenúa', () => {
    const { container } = montar();
    abrirEstado();
    fireEvent.click(total('Disponibles'));
    expect(screen.getByText('Resaltado: 1 unidad disponible · 1 no está en el mapa')).toBeTruthy();
    expect(container.querySelectorAll('[data-objeto][opacity]')).toHaveLength(0);
    expect(pestana('Flota').getAttribute('aria-selected')).toBe('true');
  });
});

describe('Operación · avisos sobre el mapa', () => {
  const aviso = () => document.querySelector('[data-aviso="dato"]')?.textContent ?? '';
  // Lo que oye un lector de pantalla: la región fija de anuncios, no la tarjeta con su contador.
  const anunciado = () => [...document.querySelectorAll('[data-anuncios] p')].map((p) => p.textContent);

  it('el texto anunciado no cambia con cada segundo de atraso', () => {
    const { actualizar } = montar({ props: { segundosDesdeActualizacion: 12 } });
    expect(anunciado()).toContain('Los datos del mapa no se están actualizando');
    actualizar(undefined, { segundosDesdeActualizacion: 13 });
    expect(anunciado()).toContain('Los datos del mapa no se están actualizando');
    expect(anunciado().some((texto) => texto?.includes('13'))).toBe(false);
    expect(aviso()).toContain('hace 13 s');
  });
  it('dato de hace 12 s: aviso con el panel cerrado', () => {
    montar({ props: { segundosDesdeActualizacion: 12 } });
    expect(aviso()).toContain('Sin actualizaciones hace 12 s');
  });
  it('sin conexión: aviso con la antigüedad del último dato', () => {
    montar({ props: { conectado: false, segundosDesdeActualizacion: 12 } });
    expect(aviso()).toContain('Sin conexión · último dato hace 12 s · reintentando');
  });
  it('con el dato al día no hay aviso', () => {
    montar({ props: { segundosDesdeActualizacion: 3 } });
    expect(screen.queryByText(/Sin conexión|Sin actualizaciones/)).toBeNull();
  });
  it('un crítico nuevo se avisa y "Ver" abre Resumen', () => {
    const datos = datosRubrica();
    const sinAveria = { ...datos, flota: datos.flota.map((u) => (u.codigo === 'B-01' ? { ...u, estado: 'DISPONIBLE' as const } : u)) };
    const { actualizar, cambios } = montar({ datos: sinAveria });
    expect(screen.queryByText(/Crítico nuevo/)).toBeNull();
    act(() => actualizar(datos));
    expect(screen.getByText(/Pedido urgente nuevo: Bicicleta B-01/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver urgentes' }));
    expect(cambios.at(-1)).toBe('resumen');
    expect(screen.queryByText(/Crítico nuevo/)).toBeNull();
  });
  it('la pantalla no muestra la versión: queda en la barra inferior de las otras pantallas (A01)', () => {
    const { container } = montar();
    expect(container.textContent).not.toContain(__APP_COMMIT__);
  });
});

describe('Operación · atajos desactivables (WCAG 2.1.4)', () => {
  it('desactivar los atajos en la ayuda los apaga, salvo Esc, y se recuerda', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Ayuda y atajos' }));
    const interruptor = screen.getByRole('checkbox', { name: 'Atajos de teclado' }) as HTMLInputElement;
    expect(interruptor.checked).toBe(true);
    fireEvent.click(interruptor);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    tecla(']');
    expect(panel()).toBeNull();
    cleanup();
    montar();
    tecla(']');
    expect(panel()).toBeNull();
    // Esc sigue funcionando: quita el resaltado.
    abrirEstado();
    fireEvent.click(total('Urgentes'));
    tecla('Escape');
    tecla('Escape');
    expect(resaltado()).toBeNull();
  });
});

describe('Operación · celular', () => {
  const sigue = (antes: Element, despues: Element) =>
    Boolean(antes.compareDocumentPosition(despues) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('la barra va en horizontal bajo el mapa', () => {
    celular();
    const { container } = montar();
    const barra = screen.getByRole('tablist');
    expect(barra.getAttribute('aria-orientation')).toBe('horizontal');
    expect(sigue(container.querySelector('[data-zona="mapa"]')!, barra)).toBe(true);
  });
  it('tampoco en celular muestra la versión', () => {
    celular();
    const { container } = montar();
    expect(container.textContent).not.toContain(__APP_COMMIT__);
  });
  it('el panel abierto ocupa toda el área y se cierra con un botón dentro, sin lengüeta', () => {
    celular();
    const { container } = montar();
    abrirEstado();
    expect(panel()!.parentElement!.className).toContain('inset-0');
    expect(container.querySelector('[data-lengueta]')).toBeNull();
    fireEvent.click(ocultar());
    expect(panel()).toBeNull();
  });
});

describe('Operación · el foco del teclado no se pierde (WCAG 2.4.3)', () => {
  const activar = (elemento: HTMLElement) => {
    act(() => elemento.focus());
    fireEvent.click(elemento);
  };

  it('abrir una pestaña lo deja en ella; ocultar el panel lo devuelve a esa pestaña', () => {
    montar();
    activar(pestana('Pedidos'));
    expect(document.activeElement).toBe(pestana('Pedidos'));
    activar(ocultar());
    expect(document.activeElement).toBe(pestana('Pedidos'));
  });
  it('"Mostrar paneles" deja el foco en el botón Solo mapa', () => {
    montar();
    tecla('f');
    activar(screen.getByRole('button', { name: 'Mostrar paneles' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Solo mapa' }));
  });
  it('un atajo con el foco fuera del panel no lo mueve', () => {
    montar();
    tecla(']');
    expect(document.activeElement).toBe(document.body);
  });
});
