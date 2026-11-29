import { describe, expect, it } from 'vitest';
import { datosRubrica, MIN } from '../test/rubrica/escenario';
import type { DatosOperacion, PedidoOperacion } from '../types/operacion';
import { alertasOperacion, conteoAtencion } from './atencion';
import { resumenRiesgo } from './operacion';

const conPedidoEnEspera = (minutosEsperando: number): DatosOperacion => {
  const datos = datosRubrica();
  const base = datos.pedidos['#1004'];
  const pedido: PedidoOperacion = {
    ...base,
    codigo: '#9999',
    estado: 'En espera',
    registroFecha: new Date(datos.reloj.getTime() - minutosEsperando * MIN),
  };
  return { ...datos, pedidos: { ...datos.pedidos, [pedido.codigo]: pedido } };
};

describe('alertas de operación', () => {
  it('las críticas van antes que los avisos', () => {
    const alertas = alertasOperacion(datosRubrica());
    const primerAviso = alertas.findIndex((a) => a.gravedad === 'aviso');
    expect(alertas.slice(0, primerAviso).every((a) => a.gravedad === 'critica')).toBe(true);
    expect(alertas.slice(primerAviso).every((a) => a.gravedad === 'aviso')).toBe(true);
  });

  it('la primera es la avería de la bicicleta, con su regreso y su posición', () => {
    const [primera] = alertasOperacion(datosRubrica());
    expect(primera.grupo).toBe('flota');
    expect(primera.titulo).toBe('Bicicleta B-01');
    expect(primera.detalle).toContain('hoy 10:10');
    expect(primera.detalle).toContain('(10,10)');
    expect(primera.accion).toEqual({ tipo: 'seleccionar', seleccion: { tipo: 'vehiculo', codigo: 'B-01' } });
  });

  it('el almacén con stock bajo es crítico y el que no lo tiene no aparece', () => {
    const almacenes = alertasOperacion(datosRubrica()).filter((a) => a.grupo === 'almacenes');
    expect(almacenes.some((a) => a.gravedad === 'critica' && a.titulo === 'Intermedio 2')).toBe(true);
    expect(almacenes.some((a) => a.titulo.includes('Intermedio 1'))).toBe(false);
  });

  it('el conteo es el de críticas: pedidos en rojo, la avería y el stock bajo', () => {
    const d = datosRubrica();
    expect(conteoAtencion(d)).toBe(resumenRiesgo(d).rojo + 2);
  });

  it('un pedido que espera unidad 45 min aparece y con 10 min no', () => {
    expect(alertasOperacion(conPedidoEnEspera(45)).some((a) => a.titulo === '#9999 espera unidad')).toBe(true);
    expect(alertasOperacion(conPedidoEnEspera(10)).some((a) => a.titulo === '#9999 espera unidad')).toBe(false);
  });
});
