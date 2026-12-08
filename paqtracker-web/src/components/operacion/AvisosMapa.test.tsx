// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INICIO_MS, unidadVista } from '../../test/fabricas';
import { destinoCargaAveriada } from '../../lib/operacion';
import type { Parada } from '../../types/operacion';
import { AvisoDatoAtrasado } from './AvisoDatoAtrasado';
import { Aviso } from '../ui';
import { AvisosAveria, ColumnaAvisos, Pildora } from './AvisosMapa';

afterEach(cleanup);

const parada = (pedido: string): Parada => ({ pedido, destino: { x: 20, y: 10 }, cantidad: 2, eta: '03/03 10:00', holgura: '02:00', nivel: 'VERDE' });
const averia = (tipo: 1 | 2 | 3) => ({ tipo, desde: new Date(INICIO_MS), vuelve: new Date(INICIO_MS + 2 * 3_600_000), trasladoCentral: null });

const tipo1ConCarga = unidadVista({ codigo: 'B-03', estado: 'AVERIADA', situacion: 'AVERIADA', averia: averia(1), paradas: [parada('#1023'), parada('#1024')] });
const rescatando = unidadVista({
  codigo: 'A-06',
  estado: 'EN_RUTA',
  situacion: 'A_TRASBORDO',
  rescate: { unidadAveriada: 'M-02', tipoAveria: 3, pedidos: ['#1030'], recibiendo: false },
});

describe('qué pasa con la carga de una averiada', () => {
  const reloj = new Date(INICIO_MS);

  it('tipo 1 con carga y sin trasbordo: la misma unidad espera la reparación y entrega sus pedidos', () => {
    expect(destinoCargaAveriada(tipo1ConCarga, reloj)).toBe('Espera la reparación (vuelve hoy 10:00) y luego entrega ella misma #1023, #1024');
  });

  it('con trasbordo o respaldo lo dice; sin carga no avisa', () => {
    expect(destinoCargaAveriada({ ...tipo1ConCarga, rescatadaPor: ['A-06'] }, reloj)).toBe('Su carga la recoge A-06 para cumplir los pedidos');
    expect(destinoCargaAveriada({ ...tipo1ConCarga, averia: averia(3), respaldadaPor: ['M-04'] }, reloj)).toBe('Sus pedidos salieron en M-04 desde el almacén');
    expect(destinoCargaAveriada({ ...tipo1ConCarga, paradas: [] }, reloj)).toBeNull();
    expect(destinoCargaAveriada(rescatando, reloj)).toBeNull();
  });
});

describe('avisos de avería sobre el mapa', () => {
  it('explican el rescate y la espera de tipo 1; tocar uno abre la unidad y la ✕ lo cierra', () => {
    const onVer = vi.fn();
    render(<AvisosAveria flota={[rescatando, tipo1ConCarga]} onVer={onVer} />);
    expect(screen.getByText(/va a recoger la carga de M-02 \(avería tipo 3\)/)).toBeTruthy();
    expect(screen.getByText(/avería tipo 1 · espera la reparación y entrega ella misma 2 pedidos/)).toBeTruthy();

    fireEvent.click(screen.getByText(/espera la reparación/));
    expect(onVer).toHaveBeenCalledWith('B-03');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso de B-03' }));
    expect(screen.queryByText(/espera la reparación/)).toBeNull();
    expect(screen.getByText(/va a recoger la carga/)).toBeTruthy();
  });

  it('el motivo se ve en pantalla, no solo en un tooltip, y los avisos son tarjetas con botón de cerrar', () => {
    render(<AvisosAveria flota={[rescatando]} onVer={() => {}} />);
    expect(screen.getByText(/M-02 tiene una avería tipo 3 · así se entrega #1030/)).toBeTruthy();
    const boton = screen.getByRole('button', { name: 'Cerrar aviso de A-06' });
    expect(boton.textContent).toBe('');
    expect(boton.closest('.rounded-card')).toBeTruthy();
  });

  it('con más de dos avisos resume el resto y los cierra todos de una vez', () => {
    const otras = ['B-04', 'B-05'].map((codigo) => ({ ...tipo1ConCarga, codigo }));
    render(<AvisosAveria flota={[rescatando, tipo1ConCarga, ...otras]} onVer={() => {}} />);
    expect(screen.getByText(/\+2 avisos de avería más/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todos los avisos de avería' }));
    expect(screen.queryByText(/espera la reparación|recoger la carga/)).toBeNull();
  });
});

describe('aviso de dato atrasado', () => {
  it('sin conexión dice que se reintenta; con conexión pero sin datos, no', () => {
    const { container, rerender } = render(<AvisoDatoAtrasado conectado={false} segundos={54} />);
    expect(container.textContent).toBe('Sin conexión · último dato hace 54 s · reintentando');
    rerender(<AvisoDatoAtrasado conectado segundos={54} />);
    expect(container.textContent).toBe('Sin actualizaciones hace 54 s');
  });

  it('se cierra con la ✕ y vuelve a aparecer si el dato se atrasa otra vez', () => {
    const { rerender } = render(<AvisoDatoAtrasado conectado={false} segundos={30} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso de conexión' }));
    expect(screen.queryByText('Sin conexión')).toBeNull();
    rerender(<AvisoDatoAtrasado conectado segundos={1} />);
    rerender(<AvisoDatoAtrasado conectado={false} segundos={30} />);
    expect(screen.getByText('Sin conexión')).toBeTruthy();
  });
});

describe('columna de avisos del mapa', () => {
  const tarjeta = (texto: string) => (
    <Aviso key={texto} flotante tono="warn">
      {texto}
    </Aviso>
  );
  const visible = (texto: string) => (screen.getByText(texto).closest('[data-aviso-flotante]') as HTMLElement).style.display !== 'none';

  it('en escritorio muestra todas las tarjetas y no ofrece «más avisos»', () => {
    render(<ColumnaAvisos solape={0}>{['uno', 'dos', 'tres'].map(tarjeta)}</ColumnaAvisos>);
    expect(['uno', 'dos', 'tres'].every(visible)).toBe(true);
    expect(screen.queryByRole('button', { name: /más/ })).toBeNull();
  });

  it('en celular muestra las dos primeras (por prioridad) y el resto queda tras «+N avisos más»', () => {
    render(
      <ColumnaAvisos solape={0} celular>
        {['uno', 'dos', 'tres', 'cuatro'].map(tarjeta)}
        <Pildora>Resaltado</Pildora>
      </ColumnaAvisos>,
    );
    expect([visible('uno'), visible('dos'), visible('tres'), visible('cuatro')]).toEqual([true, true, false, false]);
    const mas = screen.getByRole('button', { name: '+2 avisos más' });
    expect(mas.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(mas);
    expect(['uno', 'dos', 'tres', 'cuatro'].every(visible)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Ver menos avisos' }));
    expect(visible('tres')).toBe(false);
  });

  it('si se cierran las tarjetas que sobran, el botón se va', async () => {
    const { rerender } = render(
      <ColumnaAvisos solape={0} celular>
        {['uno', 'dos', 'tres'].map(tarjeta)}
      </ColumnaAvisos>,
    );
    expect(screen.getByRole('button', { name: '+1 aviso más' })).toBeTruthy();
    rerender(
      <ColumnaAvisos solape={0} celular>
        {['uno', 'dos'].map(tarjeta)}
      </ColumnaAvisos>,
    );
    await waitFor(() => expect(screen.queryByRole('button', { name: /más/ })).toBeNull());
  });
});
