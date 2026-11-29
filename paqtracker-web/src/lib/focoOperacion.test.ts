import { describe, expect, it } from 'vitest';
import { datosRubrica } from '../test/rubrica/escenario';
import type { DatosOperacion, Fraccion, PedidoOperacion } from '../types/operacion';
import { listaDelFoco, mismoFoco, objetosDelFoco, type FocoOperacion } from './focoOperacion';

const datos = datosRubrica();
const conPedido = (base: DatosOperacion, codigo: string, cambios: Partial<PedidoOperacion>): DatosOperacion => ({
  ...base,
  pedidos: { ...base.pedidos, [codigo]: { ...base.pedidos[codigo], ...cambios } },
});
const criticos: FocoOperacion = { tipo: 'holgura', nivel: 'ROJO' };
const fraccion = (unidad: string): Fraccion => ({
  codigo: `#1002·${unidad}`,
  pedido: '#1002',
  indice: 1,
  unidad,
  origen: 'CENTRAL',
  cantidad: 2,
  salida: datos.reloj,
  llegada: new Date(datos.reloj.getTime() + 3_600_000),
  estado: 'EN_CAMINO',
});

describe('lo que cuenta un total', () => {
  it('holgura: incluye los pedidos del nivel y todas las unidades que los llevan', () => {
    const fraccionado = conPedido(datos, '#1002', { fracciones: [fraccion('A-01'), fraccion('M-01')] });
    const o = objetosDelFoco(fraccionado, criticos);
    expect([...o.pedidos]).toEqual(['#1002']);
    expect([...o.unidades].sort()).toEqual(['A-01', 'M-01']);
    expect(o.dibujados).toBe(1);
    expect(o.etiqueta).toBe('1 pedido crítico');
  });
  it('la etiqueta avisa los que el mapa no dibuja', () => {
    const datosConUnRojoSinUnidad = conPedido(conPedido(datos, '#1002', { nivel: 'VERDE' }), '#1004', { nivel: 'ROJO' });
    expect(objetosDelFoco(datosConUnRojoSinUnidad, criticos).etiqueta).toBe('1 pedido crítico · 1 no está en el mapa');
    expect(objetosDelFoco(datosConUnRojoSinUnidad, criticos).dibujados).toBe(0);
  });
  it('unidades: las que están en el almacén cuentan pero no se dibujan', () => {
    const o = objetosDelFoco(datos, { tipo: 'unidades', estado: 'DISPONIBLE' });
    expect([...o.unidades]).toEqual(['A-02']);
    expect(o.pedidos.size).toBe(0);
    expect(o.dibujados).toBe(0);
    expect(o.etiqueta).toBe('1 unidad disponible · 1 no está en el mapa');
  });
  it('un foco vacío no falla', () => {
    const sinAverias = { ...datos, flota: datos.flota.filter((u) => u.estado !== 'AVERIADA') };
    const o = objetosDelFoco(sinAverias, { tipo: 'unidades', estado: 'AVERIADA' });
    expect(o.etiqueta).toBe('0 unidades averiadas');
    expect(o.dibujados).toBe(0);
  });
  it('mismoFoco compara tipo y valor', () => {
    expect(mismoFoco(criticos, { tipo: 'holgura', nivel: 'ROJO' })).toBe(true);
    expect(mismoFoco(criticos, { tipo: 'holgura', nivel: 'AMBAR' })).toBe(false);
    expect(mismoFoco(null, criticos)).toBe(false);
  });
  it.each<[FocoOperacion, ReturnType<typeof listaDelFoco>]>([
    [{ tipo: 'holgura', nivel: 'ROJO' }, { pestana: 'pedidos', filtro: 'CRITICOS' }],
    [{ tipo: 'holgura', nivel: 'AMBAR' }, { pestana: 'pedidos', filtro: 'AJUSTADOS' }],
    [{ tipo: 'holgura', nivel: 'VERDE' }, { pestana: 'pedidos', filtro: 'HOLGADOS' }],
    [{ tipo: 'pedidos', estado: 'En espera' }, { pestana: 'pedidos', filtro: 'EN_ESPERA' }],
    [{ tipo: 'pedidos', estado: 'En tránsito' }, { pestana: 'pedidos', filtro: 'EN_CAMINO' }],
    [{ tipo: 'pedidos', estado: 'Entregado' }, { pestana: 'pedidos', filtro: 'ENTREGADOS_4H' }],
    [{ tipo: 'unidades', estado: 'DISPONIBLE' }, { pestana: 'flota', filtro: 'DISPONIBLE' }],
  ])('cada total tiene su lista (%o)', (foco, lista) => expect(listaDelFoco(foco)).toEqual(lista));
});
