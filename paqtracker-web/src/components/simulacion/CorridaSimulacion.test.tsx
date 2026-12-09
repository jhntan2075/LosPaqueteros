// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAverias } from '../../hooks/useAverias';
import { ContextoAvisos } from '../../hooks/useAvisos';
import { CONSULTA_CELULAR } from '../../hooks/useConsultaMedios';
import { averiasFalsas, datosRubrica, mensajeRubrica, prepararEntornoMapa } from '../../test/rubrica/escenario';
import type { EjecucionApi, MensajeEstadoApi } from '../../types/api';
import type { DatosOperacion } from '../../types/operacion';
import { CorridaSimulacion } from './CorridaSimulacion';

// La corrida usa el mismo espacio de trabajo que Operación (mapa como hoja, controles en los márgenes, barra con
// anillos y panel a la derecha) y se distingue por su franja y sus dos pares de tiempos.

const vivo = vi.hoisted(() => ({ datos: null as unknown, conectado: true }));
vi.mock('../../hooks/useDatosOperacion', async (original) => ({
  ...(await original<typeof import('../../hooks/useDatosOperacion')>()),
  useEjecucionEnVivo: () => ({ datos: vivo.datos as DatosOperacion, error: null, recibidoEnMs: Date.now() }),
}));
vi.mock('../../hooks/useConexionStomp', () => ({ useConexionStomp: () => vivo.conectado }));

const ejecucion: EjecucionApi = {
  id: 'sim-1',
  nombre: 'Simulación 5 días',
  tipoEscenario: 'SIMULACION_PERIODO',
  estado: 'EN_CURSO',
  algoritmo: 'GA',
  fechaInicio: '2026-03-03',
  horaInicio: '00:00:00',
  dias: 5,
  relojSimulado: null,
  relojReal: null,
  parametros: { saltoConsumoScSegundos: 1, saltoAlgoritmoSaMinutos: 30, factorAceleracionK: 180, fraccionSemaforoRojo: 0.15, fraccionSemaforoAmbar: 0.4 },
  indicadores: null,
  flota: { autos: 10, motos: 15, bicicletas: 12 },
  historica: false,
  resultado: null,
};

const nada = () => {};
const corrida = (mensaje: Partial<MensajeEstadoApi> = {}) => {
  vivo.datos = datosRubrica({ tipoEscenario: 'SIMULACION_PERIODO', factorAceleracion: 180, ...mensaje });
  return render(
    <ContextoAverias.Provider value={averiasFalsas()}>
      <ContextoAvisos.Provider value={nada}>
        <CorridaSimulacion ejecucion={ejecucion} onSalir={nada} />
      </ContextoAvisos.Provider>
    </ContextoAverias.Provider>,
  );
};
const pestanas = () => within(screen.getByRole('tablist', { name: 'Paneles del mapa' })).getAllByRole('tab');
const abrir = (nombre: RegExp) => fireEvent.click(screen.getByRole('tab', { name: nombre }));

beforeEach(() => {
  prepararEntornoMapa();
  localStorage.clear();
  vivo.conectado = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Simulación · mapa', () => {
  it('dibuja la ciudad como hoja sobre azul, sin ejes, y con los ajustes del tema oscuro', () => {
    const { container } = corrida();
    const mapa = container.querySelector('[aria-roledescription="mapa"]')!;
    expect(mapa.className).toContain('bg-margen-mapa');
    expect(container.querySelector('rect[data-territorio]')).toBeTruthy();
    expect(container.querySelector('svg.absolute')!.textContent).not.toMatch(/\d+k/);
    expect(container.querySelector('svg.lienzo-mapa.absolute')).toBeTruthy();
  });

  it('no repite sobre el mapa los indicadores de la barra', () => {
    corrida();
    expect(screen.queryByRole('region', { name: 'Ocupación global' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ver incidencias/ })).toBeNull();
  });
});

describe('Simulación · barra y panel', () => {
  it('la barra es la de Operación: mismas pestañas, con la ocupación de flota y almacenes (G01–G04)', () => {
    corrida();
    expect(pestanas().map((t) => t.querySelector('[data-rotulo]')!.textContent)).toEqual(['Resumen', 'Pedidos', 'Flota', 'Almacenes', 'Eventos']);
    expect(screen.getByRole('tab', { name: /^Flota: \d+ %/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Almacenes: \d+ %/ })).toBeTruthy();
    // Habla de la corrida y no anuncia atajos numéricos que aquí no existen.
    expect(screen.getByRole('tab', { name: /^Eventos/ }).getAttribute('title')).toBe('Qué ha pasado en la corrida');
    for (const pestana of pestanas()) expect(pestana.getAttribute('title')).not.toMatch(/\(\d\)/);
  });

  it('arranca con el panel cerrado (C11); Resumen lo abre con los totales y la solapa lo oculta', () => {
    corrida();
    expect(screen.queryByRole('complementary')).toBeNull();
    abrir(/^Resumen/);
    const panel = screen.getByRole('complementary', { name: 'Panel de la simulación' });
    expect(within(panel).getByText(/Pedidos activos/)).toBeTruthy();
    const solapa = screen.getByRole('button', { name: 'Ocultar panel' });
    expect(solapa.getAttribute('title')).toBe('Ocultar panel');
    fireEvent.click(solapa);
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('un total abre su lista, resalta en el mapa y permite volver a Resumen', () => {
    corrida();
    abrir(/^Resumen/);
    fireEvent.click(screen.getByRole('button', { name: /^Urgentes:/ }));
    expect(screen.getByText(/^Resaltado:/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quitar resaltado' }).getAttribute('title')).toBe('Quitar');
    fireEvent.click(screen.getByRole('button', { name: 'Volver a Resumen' }));
    expect(screen.getByText(/Pedidos activos/)).toBeTruthy();
  });

  it('Flota conserva el resumen en número y porcentaje de la corrida', () => {
    corrida();
    abrir(/^Flota/);
    expect(screen.getByText(/Estado de la flota · 4 unidades/).parentElement!.textContent).toContain('50 % en ruta');
  });

  it('en celular la barra va bajo el mapa', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_CELULAR, addEventListener() {}, removeEventListener() {} }));
    corrida();
    expect(screen.getByRole('tablist', { name: 'Paneles del mapa' }).getAttribute('aria-orientation')).toBe('horizontal');
  });
});

describe('Simulación · solo mapa', () => {
  it('oculta la barra y el panel, y "Mostrar paneles" los devuelve, como en Operación', () => {
    corrida();
    fireEvent.click(screen.getByRole('button', { name: 'Solo mapa' }));
    expect(screen.queryByRole('tablist', { name: 'Paneles del mapa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar paneles' }));
    expect(pestanas().length).toBeGreaterThan(0);
  });

  it('el aviso de "Solo mapa" se cierra con su ✕ sin salir del modo, para no tapar el mapa', () => {
    corrida();
    fireEvent.click(screen.getByRole('button', { name: 'Solo mapa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar aviso de solo mapa' }));
    expect(screen.queryByRole('button', { name: 'Mostrar paneles' })).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Paneles del mapa' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Solo mapa' }).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Simulación · colapso', () => {
  it('el diagnóstico ocupa la zona del panel y, al cerrarlo, queda un acceso para reabrirlo', () => {
    const { container } = corrida({ estado: 'COLAPSADA' });
    const trabajo = () => container.querySelector<HTMLElement>('[data-zona="trabajo"]')!;
    expect(within(trabajo()).getByRole('complementary', { name: 'Diagnóstico del colapso' })).toBeTruthy();
    // La barra sigue a mano, sin ninguna pestaña marcada.
    expect(pestanas().filter((t) => t.getAttribute('aria-selected') === 'true')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar diagnóstico' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver diagnóstico del colapso' }));
    expect(screen.getByRole('complementary', { name: 'Diagnóstico del colapso' })).toBeTruthy();
  });

  it('al pasar del diagnóstico a una pestaña y ocultarla, el diagnóstico no vuelve solo', () => {
    corrida({ estado: 'COLAPSADA' });
    abrir(/^Resumen/);
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar panel' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ver diagnóstico del colapso' })).toBeTruthy();
  });
});

describe('Simulación · con lo agregado en main', () => {
  it('la velocidad se cambia desde la franja y ocupa el sitio del texto del reloj acelerado', () => {
    const { container } = corrida();
    const franjaDeModo = within(container.querySelector<HTMLElement>('[data-franja="modo"]')!);
    expect(franjaDeModo.getByRole('group', { name: /Velocidad de la simulación/ })).toBeTruthy();
    expect(franjaDeModo.getByRole('button', { name: '×180' }).getAttribute('aria-pressed')).toBe('true');
    expect(franjaDeModo.queryByText(/reloj acelerado/)).toBeNull();
  });

  it('terminada la corrida no ofrece cambiar la velocidad', () => {
    corrida({ estado: 'FINALIZADA' });
    expect(screen.queryByRole('group', { name: /Velocidad de la simulación/ })).toBeNull();
  });

  it('una unidad en mantenimiento preventivo cuenta en los totales de Resumen y en Flota', () => {
    const base = datosRubrica().flota;
    expect(base.length).toBe(4);
    corrida({ unidades: mensajeRubrica().unidades!.map((u) => (u.codigo === 'A-02' ? { ...u, estado: 'EN_MANTENIMIENTO' } : u)) });
    abrir(/^Resumen/);
    fireEvent.click(screen.getByRole('button', { name: 'En mantenimiento: 1' }));
    expect(screen.getByText(/^Resaltado: 1 unidad en mantenimiento/)).toBeTruthy();
    expect(screen.getByText('1 unidad en mantenimiento preventivo')).toBeTruthy();
    expect(screen.getByText('Carga, refrigerio y mantenimiento')).toBeTruthy();
  });
});

describe('Simulación · pantallas bajas', () => {
  it('el mapa conserva 320 px de alto: si no caben las franjas, la pantalla se desplaza', () => {
    const { container } = corrida();
    const area = container.querySelector('[data-area]')!;
    expect(area.parentElement!.className).toContain('min-h-[320px]');
    // En celular suma la barra de pestañas y las dos filas de controles.
    expect(area.parentElement!.className).toContain('max-sm:min-h-[480px]');
    expect(area.parentElement!.parentElement!.className).toContain('overflow-y-auto');
  });

  it('el cuerpo del diagnóstico se puede recorrer con el teclado', () => {
    corrida({ estado: 'COLAPSADA' });
    expect(screen.getByRole('region', { name: 'Detalle del diagnóstico' }).getAttribute('tabindex')).toBe('0');
  });
});

describe('Simulación · franjas', () => {
  const franja = (contenedor: HTMLElement) => within(contenedor.querySelector<HTMLElement>('[data-franja="modo"]')!);

  it('la franja de modo es el título, dice el estado una sola vez y reúne las acciones', () => {
    const { container } = corrida();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Simulación 5 días');
    expect(franja(container).getByRole('button', { name: 'Volver al listado de simulaciones' })).toBeTruthy();
    expect(franja(container).getByRole('button', { name: 'Detener simulación' })).toBeTruthy();
    expect(screen.getAllByText('En ejecución')).toHaveLength(1);
    // La duración estimada y la leyenda de marcas están en el detalle: con alto de sobra (768 px) arranca abierto
    // en la columna, se pliega con su botón y se recuerda.
    expect(franja(container).getByText('Duración estimada 40:00')).toBeTruthy();
    fireEvent.click(franja(container).getByRole('button', { name: 'Detalle de la corrida' }));
    expect(franja(container).queryByText('Duración estimada 40:00')).toBeNull();
    expect(localStorage.getItem('paqtracker.detalleCorridaAbierto')).toBe('0');
  });

  it('el avance y los tiempos van en la columna de la izquierda: el mapa queda despejado', () => {
    const { container } = corrida();
    expect(franja(container).getByRole('progressbar', { name: 'Avance de la corrida' })).toBeTruthy();
    expect(container.querySelector('[data-tiempos="en-linea"]')).toBeNull();
    expect(container.querySelector('[data-hueco-relojes]')!.textContent).toBe('');
    const tiempos = franja(container);
    expect(tiempos.getByRole('region', { name: 'Simulado' })).toBeTruthy();
    expect(tiempos.getByRole('region', { name: 'Real' })).toBeTruthy();
    // El estado de la conexión se escribe al pie de la tarjeta.
    expect(tiempos.getByText('Conectado')).toBeTruthy();
  });

  it('plegada, la columna queda en un riel y los tiempos flotan sobre el mapa', () => {
    const { container } = corrida();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar la barra de la simulación' }));
    expect(container.querySelector('[data-franja="modo"]')!.hasAttribute('data-plegada')).toBe(true);
    // El riel conserva lo esencial: el avance, detener y cómo volver a desplegarla.
    expect(franja(container).getByRole('progressbar', { name: 'Avance de la corrida' })).toBeTruthy();
    expect(franja(container).getByRole('button', { name: 'Detener simulación' })).toBeTruthy();
    const tiempos = within(container.querySelector<HTMLElement>('[data-zona="mapa"] [data-hueco-relojes]')!);
    expect(tiempos.getByRole('region', { name: 'Simulado' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar la barra de la simulación' }));
    expect(container.querySelector('[data-hueco-relojes]')!.textContent).toBe('');
  });

  it('en celular los controles vuelven a ser una franja arriba del mapa', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta === CONSULTA_CELULAR, addEventListener() {}, removeEventListener() {} }));
    const { container } = corrida();
    expect(container.querySelector('[data-franja="modo"]')!.hasAttribute('data-disposicion')).toBe(false);
    vi.unstubAllGlobals();
  });

  it('la barra de modo es una tarjeta a la izquierda del mapa, fuera de él', () => {
    const { container } = corrida();
    const barra = container.querySelector<HTMLElement>('[data-franja="modo"]')!;
    expect(barra.className).toContain('rounded-card');
    expect(barra.className).toContain('shadow-xs');
    // Va antes que el mapa, en la página, no dentro de él.
    expect(barra.closest('[data-zona="mapa"]')).toBeNull();
    expect(barra.compareDocumentPosition(container.querySelector('[data-zona="mapa"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('avisa si la duración estimada se sale de la ventana de 30 a 60 min', () => {
    const { container } = corrida({ factorAceleracion: 3600 });
    // El aviso se ve en el botón de detalle, y el detalle (abierto en la columna) dice cuánto se sale.
    expect(franja(container).getByRole('button', { name: /^Detalle de la corrida: la duración estimada se sale de/ })).toBeTruthy();
    expect(franja(container).getByText('Duración estimada 02:00, fuera de 30–60 min')).toBeTruthy();
  });

  it('no lleva barra inferior ni muestra la versión', () => {
    const { container } = corrida({ estado: 'FINALIZADA' });
    expect(container.querySelector('footer')).toBeNull();
    expect(container.textContent).not.toMatch(/v\d+\.\d+\.\d+|actualizado hace|estado al detenerla/);
    // El estado de la corrida lo sigue diciendo la franja.
    expect(franja(container).getByText('Detenida')).toBeTruthy();
  });

  it('sin conexión se avisa sobre el mapa mientras la corrida avanza', () => {
    vivo.conectado = false;
    const { container } = corrida();
    const mapa = container.querySelector<HTMLElement>('[data-zona="mapa"]')!;
    // El aviso dice qué pasa y desde cuándo; el estado de la tarjeta de relojes lo confirma con una palabra.
    expect(within(mapa.querySelector<HTMLElement>('[data-aviso="dato"]')!).getByText('Sin conexión')).toBeTruthy();
    expect(franja(container).getByText('Sin conexión')).toBeTruthy();
  });

  it('terminada la corrida no avisa del dato: el servidor ya no difunde', () => {
    vivo.conectado = false;
    const { container } = corrida({ estado: 'FINALIZADA' });
    expect(container.querySelector('[data-aviso="dato"]')).toBeNull();
  });
});
