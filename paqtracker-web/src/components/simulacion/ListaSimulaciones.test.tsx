// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, clienteApi } from '../../services/clienteApi';
import type { EjecucionApi } from '../../types/api';
import { ListaSimulaciones } from './ListaSimulaciones';

// Página de entrada de Simulación: lista de corridas del servidor con búsqueda, filtro por estado, aviso de las
// que siguen vivas y "Duplicar configuración".

const base: EjecucionApi = {
  id: 'sim-1',
  nombre: 'Simulación base',
  tipoEscenario: 'SIMULACION_PERIODO',
  estado: 'FINALIZADA',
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

const una = (id: string, resto: Partial<EjecucionApi> = {}): EjecucionApi => ({ ...base, id, nombre: `Corrida ${id}`, ...resto });

const mostrar = (lista: EjecucionApi[] | Error, props: Partial<React.ComponentProps<typeof ListaSimulaciones>> = {}) => {
  if (lista instanceof Error) vi.spyOn(clienteApi, 'listarEjecuciones').mockRejectedValue(lista);
  else vi.spyOn(clienteApi, 'listarEjecuciones').mockResolvedValue(lista);
  const acciones = { onAbrir: vi.fn(), onNueva: vi.fn(), onDuplicar: vi.fn(), ...props };
  render(<ListaSimulaciones {...acciones} />);
  return acciones;
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ListaSimulaciones', () => {
  it('mientras carga avisa, y sin simulaciones invita a crear la primera', async () => {
    const { onNueva } = mostrar([]);
    expect(screen.getByRole('status').textContent).toContain('Cargando simulaciones');

    await screen.findByText('Aún no hay simulaciones');
    fireEvent.click(screen.getByRole('button', { name: 'Crear la primera simulación' }));

    expect(onNueva).toHaveBeenCalled();
  });

  it('si el servidor falla, lo dice y deja reintentar', async () => {
    mostrar(new ErrorDeApi(500, 'Servidor caído'));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Servidor caído');

    vi.mocked(clienteApi.listarEjecuciones).mockResolvedValue([una('a')]);
    fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));

    await screen.findByText('Corrida a');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lista de la más reciente a la más antigua y deja fuera la operación día a día', async () => {
    mostrar([una('vieja'), una('dia', { tipoEscenario: 'DIA_A_DIA' }), una('nueva')]);

    await screen.findByText('Corrida nueva');
    const filas = screen.getAllByRole('row').slice(1);

    expect(filas).toHaveLength(2);
    expect(filas[0].textContent).toContain('Corrida nueva');
    expect(filas[1].textContent).toContain('Corrida vieja');
    expect(screen.queryByText('Corrida dia')).toBeNull();
    expect(screen.getByText('2 en el servidor')).toBeTruthy();
  });

  it('cada fila dice el escenario, la flota y el inicio simulado', async () => {
    mostrar([una('a'), una('b', { tipoEscenario: 'COLAPSO_LOGISTICO' })]);

    const fila = (await screen.findByText('Corrida a')).closest('tr') as HTMLElement;

    expect(fila.textContent).toContain('Simulación 5 días');
    expect(fila.textContent).toContain('3 A · 4 M · 5 B');
    expect(fila.textContent).toContain('03/03/2026 08:30');
    expect(screen.getByText('Corrida b').closest('tr')?.textContent).toContain('Hasta el colapso');
  });

  it('una corrida viva se avisa arriba y se retoma desde allí', async () => {
    const viva = una('viva', { estado: 'EN_CURSO', relojSimulado: '2026-03-04 10:00' });
    const { onAbrir } = mostrar([una('a'), viva]);

    await screen.findByText(/Corrida viva · en curso/);
    expect(screen.getByText('Reloj simulado: 2026-03-04 10:00')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Retomar corrida/ }));

    expect(onAbrir).toHaveBeenCalledWith(viva);
  });

  it('una guardada que figura en curso se lee como interrumpida y solo permite ver el resultado', async () => {
    mostrar([una('cortada', { estado: 'EN_CURSO', historica: true })]);

    const fila = (await screen.findByText('Corrida cortada')).closest('tr') as HTMLElement;

    expect(within(fila).getByText('Interrumpida')).toBeTruthy();
    expect(within(fila).getByRole('button', { name: /Ver resultado/ })).toBeTruthy();
    expect(screen.queryByText(/Retomar corrida/)).toBeNull();
  });

  it('muestra las entregas y los incumplimientos de las que ya tienen resultado', async () => {
    mostrar([
      una('r', {
        resultado: {
          metricas: { entregas: 1234, incumplimientos: 12 },
        } as EjecucionApi['resultado'],
      }),
    ]);

    await screen.findByText('Corrida r');

    expect(screen.getByText(/1\.234 entregas · 12 fuera de plazo|1,234 entregas · 12 fuera de plazo|1 234 entregas · 12 fuera de plazo/)).toBeTruthy();
  });

  it('filtra por estado y cuenta cada grupo', async () => {
    mostrar([una('f', { estado: 'FINALIZADA' }), una('c', { estado: 'COLAPSADA' }), una('e', { estado: 'EN_CURSO' })]);
    await screen.findByText('Corrida f');

    expect(screen.getByRole('tab', { name: 'Todas (3)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'En curso (1)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Colapsadas (1)' }));

    const filas = screen.getAllByRole('row').slice(1);
    expect(filas).toHaveLength(1);
    expect(filas[0].textContent).toContain('Corrida c');
  });

  it('busca por nombre o código sin distinguir mayúsculas y, sin coincidencias, ofrece limpiar los filtros', async () => {
    mostrar([una('SIM-001', { nombre: 'Corrida alfa' }), una('SIM-002', { nombre: 'Corrida beta' })]);
    await screen.findByText('Corrida alfa');

    fireEvent.change(screen.getByLabelText('Buscar por nombre o código'), { target: { value: 'BETA' } });
    expect(screen.queryByText('Corrida alfa')).toBeNull();
    expect(screen.getByText('Corrida beta')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar por nombre o código'), { target: { value: 'sim-001' } });
    expect(screen.getByText('Corrida alfa')).toBeTruthy();
    expect(screen.queryByText('Corrida beta')).toBeNull();

    fireEvent.change(screen.getByLabelText('Buscar por nombre o código'), { target: { value: 'zzz' } });
    expect(screen.getByText('Ninguna simulación coincide')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));

    expect(screen.getByText('Corrida alfa')).toBeTruthy();
    expect((screen.getByLabelText('Buscar por nombre o código') as HTMLInputElement).value).toBe('');
  });

  it('muestra de a 10 y "Mostrar más" trae el resto', async () => {
    mostrar(Array.from({ length: 13 }, (_, i) => una(`n${i}`)));
    await screen.findByText('Corrida n12');

    expect(screen.getAllByRole('row').slice(1)).toHaveLength(10);
    expect(screen.getByText('Mostrando 10 de 13')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar 3 más' }));

    expect(screen.getAllByRole('row').slice(1)).toHaveLength(13);
    expect(screen.getByText('Mostrando 13 de 13')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Mostrar \d+ más/ })).toBeNull();
  });

  it('abre una corrida, duplica su configuración y crea una nueva desde el encabezado', async () => {
    const ejecucion = una('a');
    const { onAbrir, onDuplicar, onNueva } = mostrar([ejecucion]);
    const fila = (await screen.findByText('Corrida a')).closest('tr') as HTMLElement;

    fireEvent.click(within(fila).getByRole('button', { name: /Ver corrida/ }));
    fireEvent.click(within(fila).getByRole('button', { name: 'Duplicar la configuración de Corrida a' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nueva simulación' }));

    expect(onAbrir).toHaveBeenCalledWith(ejecucion);
    expect(onDuplicar).toHaveBeenCalledWith(ejecucion);
    expect(onNueva).toHaveBeenCalled();
  });

  it('"Actualizar" vuelve a pedir la lista', async () => {
    mostrar([una('a')]);
    await screen.findByText('Corrida a');
    expect(clienteApi.listarEjecuciones).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() => expect(clienteApi.listarEjecuciones).toHaveBeenCalledTimes(2));
  });
});
