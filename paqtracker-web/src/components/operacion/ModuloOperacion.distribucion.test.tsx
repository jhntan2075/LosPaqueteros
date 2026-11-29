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

const estado = () => screen.queryByRole('complementary', { name: 'Estado de la operación' });
const trabajo = () => screen.queryByRole('complementary', { name: 'Incidencias, flota y bitácora' });
const tecla = (key: string) => fireEvent.keyDown(window, { key });
const total = (etiqueta: string) => within(estado()!).getByRole('button', { name: new RegExp(`^${etiqueta}:`) });
const resaltado = () => screen.queryByRole('button', { name: 'Quitar resaltado' });
const pantallaAngosta = () =>
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta === CONSULTA_PANELES_FLOTANTES,
    addEventListener() {},
    removeEventListener() {},
  }));

describe('Operación · distribución', () => {
  it('arranca con los dos paneles cerrados y la ocupación global visible', () => {
    montar();
    expect(estado()).toBeNull();
    expect(trabajo()).toBeNull();
    const ocupacion = within(screen.getByRole('region', { name: 'Ocupación global' }));
    expect(ocupacion.getByRole('button', { name: /^Flota: 78 %/ })).toBeTruthy();
    expect(ocupacion.getByRole('button', { name: /^Almacenes: 25 %/ })).toBeTruthy();
  });
  it('el área es un contenedor de tamaño y el mapa pide 70/50 del alto', () => {
    const { container } = montar();
    expect(container.querySelector('[data-area]')!.className).toContain('[container-type:size]');
    const mapa = container.querySelector('[data-columna="mapa"]')!.className;
    expect(mapa).toContain('w-[min(100cqw,calc(100cqh*70/50))]');
    expect(mapa).toContain('h-[min(100cqh,calc(100cqw*50/70))]');
  });
  it('[ abre el estado, ] el trabajo, F deja solo el mapa y 1–5 eligen pestaña', () => {
    const { cambios } = montar();
    tecla('[');
    expect(estado()).toBeTruthy();
    tecla(']');
    expect(trabajo()).toBeTruthy();
    tecla('f');
    expect(estado()).toBeNull();
    expect(trabajo()).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    tecla('f');
    expect(estado()).toBeTruthy();
    ['incidencias', 'flota', 'almacenes', 'pedidos', 'bitacora'].forEach((pestana, i) => {
      tecla(String(i + 1));
      expect(cambios.at(-1)).toBe(pestana);
    });
  });
  it('con la pantalla oculta (visible=false) los atajos no actúan', () => {
    montar({ props: { visible: false } });
    tecla('[');
    tecla('1');
    expect(estado()).toBeNull();
    expect(trabajo()).toBeNull();
  });
  it('abrir el panel de trabajo bajo 1280 px cierra el estado', () => {
    pantallaAngosta();
    montar();
    tecla('[');
    expect(estado()).toBeTruthy();
    tecla(']');
    expect(trabajo()).toBeTruthy();
    expect(estado()).toBeNull();
    tecla('[');
    expect(estado()).toBeTruthy();
    expect(trabajo()).toBeNull();
  });
});

describe('Operación · enlaces y navegación', () => {
  it('?panel=resumen abre el estado y limpia la URL', () => {
    const { cambios } = montar({ subvista: 'resumen' });
    expect(estado()).toBeTruthy();
    expect(trabajo()).toBeNull();
    expect(cambios).toContain('vivo');
  });
  it('?panel=bitacora abre Eventos', () => {
    montar({ subvista: 'bitacora' });
    expect(screen.getByRole('tab', { name: 'Eventos' }).getAttribute('aria-selected')).toBe('true');
    expect(estado()).toBeNull();
  });
  it('pedidoAEnfocar abre el detalle del pedido', () => {
    montar({ props: { pedidoAEnfocar: '#1001' } });
    expect(within(trabajo()!).getByRole('heading', { name: /#1001/ })).toBeTruthy();
  });
});

describe('Operación · resaltar un total', () => {
  const conCriticosFiltrados = () =>
    within(screen.getByRole('group', { name: 'Filtrar pedidos' }))
      .getByRole('button', { name: 'Críticos' })
      .getAttribute('aria-pressed');

  it('pulsar Críticos abre Pedidos filtrado y resalta; pulsarlo otra vez quita el resaltado y deja la lista', () => {
    const { container } = montar();
    tecla('[');
    fireEvent.click(total('Críticos'));
    expect(conCriticosFiltrados()).toBe('true');
    expect(resaltado()).toBeTruthy();
    expect(screen.getByText('Resaltado: 1 pedido crítico')).toBeTruthy();
    expect(objetoMapa(container, 'vehiculo:A-01')!.getAttribute('opacity')).toBe('0.2');
    expect(objetoMapa(container, 'vehiculo:M-01')!.getAttribute('opacity')).toBeNull();
    fireEvent.click(total('Críticos'));
    expect(resaltado()).toBeNull();
    expect(conCriticosFiltrados()).toBe('true');
    expect(objetoMapa(container, 'vehiculo:A-01')!.getAttribute('opacity')).toBeNull();
  });
  it('un total resaltado se recalcula con otra instantánea y Esc lo quita', () => {
    const datos = datosRubrica();
    const { actualizar } = montar({ datos });
    tecla('[');
    fireEvent.click(total('Críticos'));
    const sinCriticos = {
      ...datos,
      pedidos: Object.fromEntries(Object.entries(datos.pedidos).map(([c, p]) => [c, { ...p, nivel: 'VERDE' as const }])),
    };
    actualizar(sinCriticos);
    expect(screen.getByText('Resaltado: 0 pedidos críticos')).toBeTruthy();
    tecla('Escape');
    expect(resaltado()).toBeNull();
  });
  it('si nada del total está en el mapa, no se atenúa', () => {
    const { container } = montar();
    tecla('[');
    fireEvent.click(total('Disponibles'));
    expect(screen.getByText('Resaltado: 1 unidad disponible · 1 no está en el mapa')).toBeTruthy();
    expect(container.querySelectorAll('[data-objeto][opacity]')).toHaveLength(0);
    expect(screen.getByRole('tab', { name: /^Flota/ }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('Operación · estado de los paneles', () => {
  it('al volver a montar arranca cerrado aunque se haya dejado abierto', () => {
    montar();
    tecla('[');
    cleanup();
    montar();
    expect(estado()).toBeNull();
  });
  it('al ocultar y mostrar la pantalla (visible) conserva lo abierto', () => {
    const { actualizar } = montar({ props: { visible: true } });
    tecla('[');
    tecla(']');
    actualizar(undefined, { visible: false });
    actualizar(undefined, { visible: true });
    expect(estado()).toBeTruthy();
    expect(trabajo()).toBeTruthy();
  });
});

describe('Operación · avisos sobre el mapa', () => {
  const aviso = () => document.querySelector('[data-aviso="dato"]')?.textContent ?? '';
  const anunciado = () => document.querySelector('[data-aviso="dato"] [role="status"]')!.textContent;

  it('el texto anunciado no cambia con cada segundo de atraso', () => {
    const { actualizar } = montar({ props: { segundosDesdeActualizacion: 12 } });
    expect(anunciado()).toBe('Sin actualizaciones');
    actualizar(undefined, { segundosDesdeActualizacion: 13 });
    expect(anunciado()).toBe('Sin actualizaciones');
    expect(aviso()).toContain('hace 13 s');
  });
  it('dato de hace 12 s: aviso con los paneles cerrados', () => {
    montar({ props: { segundosDesdeActualizacion: 12 } });
    expect(aviso()).toContain('Sin actualizaciones hace 12 s');
  });
  it('sin conexión: aviso con la antigüedad del último dato', () => {
    montar({ props: { conectado: false, segundosDesdeActualizacion: 12 } });
    expect(aviso()).toContain('Sin conexión · último dato hace 12 s');
  });
  it('con el dato al día no hay aviso', () => {
    montar({ props: { segundosDesdeActualizacion: 3 } });
    expect(screen.queryByText(/Sin conexión|Sin actualizaciones/)).toBeNull();
  });
  it('un crítico nuevo se avisa y "Ver" abre Incidencias', () => {
    const datos = datosRubrica();
    const sinAveria = { ...datos, flota: datos.flota.map((u) => (u.codigo === 'B-01' ? { ...u, estado: 'DISPONIBLE' as const } : u)) };
    const { actualizar, cambios } = montar({ datos: sinAveria });
    expect(screen.queryByText(/Crítico nuevo/)).toBeNull();
    act(() => actualizar(datos));
    expect(screen.getByText(/Crítico nuevo: Bicicleta B-01/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver' }));
    expect(cambios.at(-1)).toBe('incidencias');
    expect(screen.queryByText(/Crítico nuevo/)).toBeNull();
  });
  it('la versión y el commit se ven sobre el mapa al iniciar', () => {
    const { container } = montar();
    expect(container.querySelector('[data-columna="mapa"]')!.textContent).toContain(`v${__APP_VERSION__} · ${__APP_COMMIT__}`);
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
    tecla('[');
    expect(estado()).toBeNull();
    cleanup();
    montar();
    tecla('[');
    expect(estado()).toBeNull();
    // Esc sigue funcionando: quita el resaltado.
    fireEvent.click(screen.getByRole('button', { name: /Abrir estado de la operación/ }));
    fireEvent.click(total('Críticos'));
    tecla('Escape');
    tecla('Escape');
    expect(resaltado()).toBeNull();
  });
});

describe('Operación · celular', () => {
  const celular = () =>
    vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: consulta === CONSULTA_CELULAR || consulta === CONSULTA_PANELES_FLOTANTES,
      addEventListener() {},
      removeEventListener() {},
    }));
  const sigue = (antes: Element, despues: Element) =>
    Boolean(antes.compareDocumentPosition(despues) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('la franja del estado y la barra de pestañas van bajo el mapa', () => {
    celular();
    const { container } = montar();
    const mapa = container.querySelector('[data-columna="mapa"]')!;
    const franja = screen.getByRole('button', { name: /Abrir estado de la operación/ });
    const barra = screen.getByRole('tablist');
    expect(barra.getAttribute('aria-orientation')).toBe('horizontal');
    expect(sigue(mapa, franja)).toBe(true);
    expect(sigue(franja, barra)).toBe(true);
  });
  it('la versión va fuera del recuadro del mapa, donde sus controles no la tapan (A01)', () => {
    celular();
    const { container } = montar();
    expect(container.querySelector('[data-columna="mapa"]')!.textContent).not.toContain(__APP_VERSION__);
    expect(screen.getByText(`v${__APP_VERSION__} · ${__APP_COMMIT__}`)).toBeTruthy();
  });
  it('un panel abierto ocupa toda el área', () => {
    celular();
    montar();
    tecla('[');
    expect(estado()!.className).toContain('inset-0');
    tecla(']');
    expect(trabajo()!.parentElement!.className).toContain('inset-0');
  });
});

describe('Operación · el foco del teclado no se pierde (WCAG 2.4.3)', () => {
  const activar = (elemento: HTMLElement) => {
    act(() => elemento.focus());
    fireEvent.click(elemento);
  };
  const boton = (nombre: string | RegExp) => screen.getByRole('button', { name: nombre });
  const pestana = (nombre: string) => screen.getByRole('tab', { name: new RegExp(`^${nombre}`) });

  it('abrir el estado lo deja en "Ocultar"; ocultarlo lo devuelve al botón que lo abre', () => {
    montar();
    activar(boton(/Abrir estado de la operación/));
    expect(document.activeElement).toBe(boton('Ocultar estado de la operación'));
    activar(boton('Ocultar estado de la operación'));
    expect(document.activeElement).toBe(boton(/Abrir estado de la operación/));
  });
  it('abrir una pestaña lo deja en ella; ocultar el panel lo devuelve a esa pestaña', () => {
    montar();
    activar(pestana('Pedidos'));
    expect(document.activeElement).toBe(pestana('Pedidos'));
    activar(boton('Ocultar panel de trabajo'));
    expect(document.activeElement).toBe(pestana('Pedidos'));
  });
  it('"Mostrar paneles" deja el foco en el botón Solo mapa', () => {
    montar();
    tecla('f');
    activar(boton('Mostrar paneles'));
    expect(document.activeElement).toBe(boton('Solo mapa'));
  });
  it('un atajo con el foco fuera de los paneles no lo mueve', () => {
    montar();
    tecla('[');
    tecla(']');
    expect(document.activeElement).toBe(document.body);
  });
});
