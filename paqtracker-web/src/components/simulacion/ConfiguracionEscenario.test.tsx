// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RANGOS_POR_DEFECTO, fijarRangos } from '../../config/rangosSemaforo';
import { ErrorDeApi, clienteApi } from '../../services/clienteApi';
import type { EjecucionApi, RangosSemaforoApi } from '../../types/api';
import { ConfiguracionEscenario } from './ConfiguracionEscenario';

// Formulario de una simulación nueva: la sección "Semáforos" (cada simulación lleva sus propios rangos), la
// lista de preparación del costado y la partida desde una simulación existente. La carga de archivos, la flota
// y la velocidad las cubren las pruebas de la rúbrica (rubrica.simulacion.test.tsx).

const ejecucion: EjecucionApi = {
  id: 'sim-1',
  nombre: 'Simulación 5 días',
  tipoEscenario: 'SIMULACION_PERIODO',
  estado: 'EN_CURSO',
  algoritmo: 'GA',
  fechaInicio: '2026-03-03',
  horaInicio: '08:30:00',
  dias: 5,
  relojSimulado: null,
  relojReal: null,
  parametros: { saltoConsumoScSegundos: 1, saltoAlgoritmoSaMinutos: 30, factorAceleracionK: 600, fraccionSemaforoRojo: 0.15, fraccionSemaforoAmbar: 0.4 },
  indicadores: null,
  flota: { autos: 3, motos: 4, bicicletas: 5 },
  historica: false,
  resultado: null,
};

beforeEach(() => {
  vi.spyOn(clienteApi, 'crearEjecucion').mockResolvedValue({ ...ejecucion, estado: 'CONFIGURADA' });
  vi.spyOn(clienteApi, 'iniciar').mockResolvedValue(ejecucion);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  fijarRangos(RANGOS_POR_DEFECTO);
});

const botonEjecutar = () => screen.getByRole('button', { name: 'Ejecutar simulación' }) as HTMLButtonElement;
const campo = (nombre: RegExp) => screen.getByLabelText(nombre) as HTMLInputElement;
const personalizar = () => fireEvent.click(screen.getByRole('button', { name: 'Personalizar rangos' }));
const conFecha = () => fireEvent.change(screen.getByLabelText(/Fecha de inicio/), { target: { value: '2026-03-03' } });
const enviado = () => vi.mocked(clienteApi.crearEjecucion).mock.calls[0][0];

describe('Nueva simulación · servidor lento', () => {
  it('un 504 al crearla avisa que pudo crearse igual y ofrece ir a la lista antes de reintentar', async () => {
    vi.mocked(clienteApi.crearEjecucion).mockRejectedValue(new ErrorDeApi(504, 'El servidor tardó demasiado en responder.'));
    const onVolver = vi.fn();
    render(<ConfiguracionEscenario onAbrir={() => {}} onVolver={onVolver} />);
    conFecha();
    fireEvent.click(botonEjecutar());

    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/Puede que la simulación sí se haya creado/);
    fireEvent.click(within(alerta).getByRole('button', { name: 'Ver simulaciones' }));
    expect(onVolver).toHaveBeenCalled();
  });
});

describe('Nueva simulación · semáforos', () => {
  it('por defecto muestra los rangos globales y no envía rangos propios', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const seccion = screen.getByRole('region', { name: /Semáforos/ });

    expect(within(seccion).getByText('Globales')).toBeTruthy();
    expect(within(seccion).getByText('Semáforo de tiempo restante')).toBeTruthy();
    expect(within(seccion).getByText('justo < 40 % · urgente < 15 %')).toBeTruthy();
    conFecha();
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().rangosSemaforo).toBeUndefined();
  });

  it('personalizar un rango lo envía al crear la simulación, con el formato de la API', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    fireEvent.change(campo(/Tiempo restante del pedido: rojo por debajo de/), { target: { value: '10' } });
    fireEvent.change(campo(/Carga de unidades: rojo desde/), { target: { value: '85' } });
    conFecha();
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().rangosSemaforo).toEqual({
      holgura: { rojo: 0.1, ambar: 0.4 },
      inventario: { rojo: 0.2, ambar: 0.5 },
      ocupacionUnidad: { vacio: 0, ambar: 0.7, rojo: 0.85 },
      // La API exige vacío < ámbar < rojo aquí: lleva el vacío y los dos cortes de stock.
      ocupacionAlmacen: { vacio: 0, ambar: 0.2, rojo: 0.5 },
    });
  });

  it('personalizar sin cambiar nada no envía rangos propios: el servidor copia los globales', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    expect(within(screen.getByRole('region', { name: /Semáforos/ })).getByText('Globales')).toBeTruthy();
    conFecha();
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().rangosSemaforo).toBeUndefined();
  });

  it('parte de los globales vigentes, no de los de fábrica', () => {
    fijarRangos({ ...RANGOS_POR_DEFECTO, holgura: { rojo: 0.2, ambar: 0.5 } });
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    personalizar();

    expect(campo(/Tiempo restante del pedido: rojo por debajo de/).value).toBe('20');
    expect(campo(/Tiempo restante del pedido: ámbar por debajo de/).value).toBe('50');
  });

  it('con rangos distintos de los globales la sección dice "Personalizados"', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();

    fireEvent.change(campo(/Tiempo restante del pedido: rojo por debajo de/), { target: { value: '10' } });

    const seccion = screen.getByRole('region', { name: /Semáforos/ });
    expect(within(seccion).getByText('Personalizados')).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Semáforos/ })).getByText('Personalizados')).toBeTruthy();
  });

  it('umbrales fuera de orden se explican junto al grupo y no dejan ejecutar', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    conFecha();
    expect(botonEjecutar().disabled).toBe(false);

    const rojo = campo(/Tiempo restante del pedido: rojo por debajo de/);
    fireEvent.change(rojo, { target: { value: '50' } });
    fireEvent.blur(rojo);

    expect(screen.getByText(/Tiempo restante del pedido: el rojo \(50 %\) debe ser menor que el ámbar \(40 %\)/)).toBeTruthy();
    expect(rojo.getAttribute('aria-invalid')).toBe('true');
    expect(botonEjecutar().disabled).toBe(true);
    expect(screen.getByText(/rangos del semáforo completos y en orden/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Semáforos/ }).textContent).toContain('Revisar rangos');
  });

  it('un campo vacío tampoco deja ejecutar', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    conFecha();

    fireEvent.change(campo(/Carga de unidades: ámbar desde/), { target: { value: '' } });

    expect(botonEjecutar().disabled).toBe(true);
  });

  it('la vista previa en bandas sigue lo que se escribe', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    const holgura = screen.getByRole('group', { name: 'Tiempo restante del pedido' });
    expect(within(holgura).getByText('< 15 %')).toBeTruthy();

    fireEvent.change(campo(/Tiempo restante del pedido: rojo por debajo de/), { target: { value: '25' } });

    expect(within(holgura).getByText('< 25 %')).toBeTruthy();
    expect(within(holgura).getByText('25 %–40 %')).toBeTruthy();
  });

  it('"Volver a los globales" descarta lo escrito y no envía rangos propios', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    fireEvent.change(campo(/Tiempo restante del pedido: rojo por debajo de/), { target: { value: '10' } });

    fireEvent.click(screen.getByRole('button', { name: 'Volver a los globales' }));
    expect(within(screen.getByRole('region', { name: /Semáforos/ })).getByText('Globales')).toBeTruthy();
    conFecha();
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().rangosSemaforo).toBeUndefined();
  });

  it('una simulación inválida que se vuelve a los globales deja de bloquear', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    personalizar();
    conFecha();
    fireEvent.change(campo(/Tiempo restante del pedido: rojo por debajo de/), { target: { value: '50' } });
    expect(botonEjecutar().disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Volver a los globales' }));

    expect(botonEjecutar().disabled).toBe(false);
  });
});

describe('Nueva simulación · partiendo de otra', () => {
  const propios: RangosSemaforoApi = {
    holgura: { rojo: 0.1, ambar: 0.3 },
    inventario: { rojo: 0.25, ambar: 0.6 },
    ocupacionUnidad: { vacio: 0.05, ambar: 0.6, rojo: 0.85 },
    ocupacionAlmacen: { vacio: 0.05, ambar: 0.25, rojo: 0.6 },
  };

  it('copia escenario, inicio, flota y velocidad, y avisa que los archivos no se copian', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} base={{ ...ejecucion, tipoEscenario: 'COLAPSO_LOGISTICO' }} />);

    expect(screen.getByText(/Partes de «Simulación 5 días»/)).toBeTruthy();
    expect(screen.getByText(/Los archivos no se\s+copian/)).toBeTruthy();
    expect((screen.getByRole('radio', { name: /Hasta el colapso/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText(/Fecha de inicio/) as HTMLInputElement).value).toBe('2026-03-03');
    expect((screen.getByLabelText(/Hora de inicio/) as HTMLInputElement).value).toBe('08:30');
    expect((screen.getByLabelText('Autos') as HTMLInputElement).value).toBe('3');
    expect(screen.getByRole('button', { name: '×600' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('si la simulación tenía rangos propios, arranca personalizando con ellos y los envía', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} base={{ ...ejecucion, rangosSemaforo: propios }} />);

    expect(campo(/Tiempo restante del pedido: rojo por debajo de/).value).toBe('10');
    expect(campo(/Carga de unidades: ámbar desde/).value).toBe('60');
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().rangosSemaforo).toEqual(propios);
  });
});

describe('Nueva simulación · preparación', () => {
  it('lista el estado de cada parte y lo que falta', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const preparacion = screen.getByRole('complementary', { name: 'Preparación de la simulación' });

    expect(within(preparacion).getByRole('button', { name: /Inicio.*Sin definir/ })).toBeTruthy();
    expect(within(preparacion).getByRole('button', { name: /Pedidos.*Sin archivo/ })).toBeTruthy();
    expect(within(preparacion).getByRole('button', { name: /Flota.*28 autos/ })).toBeTruthy();

    conFecha();

    expect(within(preparacion).getByRole('button', { name: /Inicio.*2026/ })).toBeTruthy();
  });

  it('muestra la duración estimada según la velocidad', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const preparacion = screen.getByRole('complementary', { name: 'Preparación de la simulación' });
    expect(within(preparacion).getByText('≈ 40 min reales')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '×1440' }));

    expect(within(preparacion).getByText('≈ 5 min reales')).toBeTruthy();
  });

  it('en "Hasta el colapso" no hay duración fija', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);

    fireEvent.click(screen.getByRole('radio', { name: /Hasta el colapso/ }));

    expect(within(screen.getByRole('complementary', { name: 'Preparación de la simulación' })).getByText('Hasta el primer colapso')).toBeTruthy();
  });

  it('con un enlace de regreso, "Simulaciones" vuelve a la lista', () => {
    const onVolver = vi.fn();
    render(<ConfiguracionEscenario onAbrir={() => {}} onVolver={onVolver} />);

    fireEvent.click(screen.getByRole('button', { name: 'Simulaciones' }));

    expect(onVolver).toHaveBeenCalled();
  });
});

describe('Nueva simulación · datos', () => {
  it('cada archivo dice si es obligatorio y para qué sirve, sin un bloque largo de explicaciones', () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    const seccion = screen.getByRole('region', { name: /Datos de la simulación/ });

    expect(within(seccion).getByText(/Obligatorio · los pedidos a entregar/)).toBeTruthy();
    expect(within(seccion).getByText(/Opcional · tramos de calle cerrados/)).toBeTruthy();
    expect(within(seccion).getByText(/Opcional · días en que una unidad no está disponible/)).toBeTruthy();
    expect(within(seccion).getByText(/Sin archivo, no habrá bloqueos/)).toBeTruthy();
    expect(within(seccion).queryByText(/lector del planificador/)).toBeNull();
    expect(screen.getByLabelText('Pedidos (ventas.AAAAMM.txt)').getAttribute('aria-describedby')).toBe('archivo-pedidos-ayuda');
  });

  it('envía el nombre opcional si se escribe y lo omite si queda vacío', async () => {
    render(<ConfiguracionEscenario onAbrir={() => {}} />);
    fireEvent.change(screen.getByLabelText('Nombre (opcional)'), { target: { value: '  Flota reducida  ' } });
    conFecha();
    fireEvent.click(botonEjecutar());

    await waitFor(() => expect(clienteApi.crearEjecucion).toHaveBeenCalled());
    expect(enviado().nombre).toBe('Flota reducida');
  });
});
