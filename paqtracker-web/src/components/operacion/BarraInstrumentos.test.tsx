// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alertasOperacion } from '../../lib/atencion';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import type { DatosOperacion } from '../../types/operacion';
import { BarraInstrumentos } from './BarraInstrumentos';

afterEach(cleanup);

type Props = Partial<React.ComponentProps<typeof BarraInstrumentos>>;
const montar = (props: Props = {}, datos: DatosOperacion = datosRubrica()) =>
  renderConDatos(<BarraInstrumentos forma="riel" activa={null} onSeleccionar={() => {}} {...props} />, datos);
const pestana = (nombre: RegExp) => screen.getByRole('tab', { name: nombre });
const nombres = () => screen.getAllByRole('tab').map((t) => t.getAttribute('data-pestana'));

describe('BarraInstrumentos', () => {
  it('tiene cinco pestañas en orden: Resumen, Pedidos, Flota, Almacenes y Eventos', () => {
    montar();
    expect(nombres()).toEqual(['resumen', 'pedidos', 'flota', 'almacenes', 'bitacora']);
    expect(screen.getAllByRole('tab').map((t) => t.querySelector('[data-rotulo]')!.textContent)).toEqual([
      'Resumen',
      'Pedidos',
      'Flota',
      'Almacenes',
      'Eventos',
    ]);
  });

  it('cada pestaña dice su dato sin abrir nada, también al lector de pantalla', () => {
    montar();
    const urgentes = alertasOperacion(datosRubrica()).filter((a) => a.gravedad === 'critica').length;
    expect(pestana(new RegExp(`^Resumen, ${urgentes} asuntos urgentes$`))).toBeTruthy();
    expect(pestana(/^Pedidos, 1 crítico de \d+ activos$/)).toBeTruthy();
    expect(pestana(/^Flota: 78 %, ocupación alta \(28 de 36\), 1 disponible$/).textContent).toContain('78 %');
    expect(pestana(/^Almacenes: 25 %, stock medio \(50 de 200\); el más bajo, Intermedio 2 con 10 %$/).textContent).toContain('25 %');
  });

  it('flota y almacenes llevan el semáforo en color y forma (G01–G04)', () => {
    montar();
    for (const nombre of [/^Flota:/, /^Almacenes:/]) {
      expect(pestana(nombre).innerHTML, String(nombre)).toContain('text-[#A16207]');
      expect(pestana(nombre).querySelector('svg path, svg rect, svg circle'), String(nombre)).toBeTruthy();
    }
  });

  it('sin unidades fuera, la flota dice — y no inventa un porcentaje', () => {
    const datos = datosRubrica();
    montar({}, { ...datos, flota: datos.flota.filter((u) => u.estado === 'DISPONIBLE') });
    expect(pestana(/^Flota: sin unidades fuera/).textContent).toContain('—');
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('sin asuntos urgentes, Resumen dice "al día"', () => {
    montar({}, { ...datosRubrica(), flota: [], pedidos: {}, almacenes: [] });
    expect(pestana(/^Resumen, nada urgente$/).textContent).toContain('al día');
  });

  it('cerrada es vertical; abierta marca la activa', () => {
    montar();
    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('vertical');
    cleanup();
    montar({ forma: 'tablero', activa: 'flota' });
    expect(screen.getByRole('tablist').getAttribute('aria-orientation')).toBe('horizontal');
    expect(pestana(/^Flota/).getAttribute('aria-selected')).toBe('true');
  });

  it('al pulsar una pestaña la elige; las flechas recorren y solo una entra con Tab', () => {
    const onSeleccionar = vi.fn();
    montar({ forma: 'tablero', activa: 'pedidos', onSeleccionar });
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
    fireEvent.click(pestana(/^Almacenes/));
    expect(onSeleccionar).toHaveBeenLastCalledWith('almacenes');
    fireEvent.keyDown(pestana(/^Pedidos/), { key: 'ArrowRight' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('flota');
    fireEvent.keyDown(pestana(/^Pedidos/), { key: 'End' });
    expect(onSeleccionar).toHaveBeenLastCalledWith('bitacora');
  });

  it('en tablero con onOcultar muestra el botón de cierre en su esquina derecha', () => {
    const onOcultar = vi.fn();
    montar({ forma: 'tablero', activa: 'resumen', onOcultar, conAtajos: true });
    const boton = screen.getByRole('button', { name: 'Ocultar panel' });
    expect(boton.getAttribute('title')).toBe('Ocultar panel ( ] )');
    fireEvent.click(boton);
    expect(onOcultar).toHaveBeenCalledTimes(1);
  });
});
