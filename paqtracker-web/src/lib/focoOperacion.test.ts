import { describe, expect, it } from 'vitest';
import { datosRubrica } from '../test/rubrica/escenario';
import type { DatosOperacion, Fraccion, PedidoOperacion } from '../types/operacion';
import { listaDelFoco, mismoFoco, objetosDelFoco, type FocoOperacion, type TotalDeEstado } from './focoOperacion';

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
  it('envíos de un almacén: sus unidades y pedidos, y cuántos dibuja el mapa', () => {
    const programada = { ...fraccion('A-02'), codigo: '#1005·1', pedido: '#1005', estado: 'PROGRAMADA' as const, salida: new Date(datos.reloj.getTime() + 600_000) };
    const conSalida = conPedido(datos, '#1002', { fracciones: [fraccion('A-01')] });
    const sinCentral = { ...conSalida, pedidos: { ...conSalida.pedidos, '#1005': { ...conSalida.pedidos['#1002'], codigo: '#1005', fracciones: [programada] } } };
    const enCamino = objetosDelFoco(sinCentral, { tipo: 'envios', almacen: 'CENTRAL', lista: 'enCamino' });
    expect([...enCamino.unidades]).toContain('A-01');
    expect(enCamino.pedidos.has('#1002')).toBe(true);
    expect(enCamino.etiqueta).toMatch(/^\d+ envíos? en camino desde Central$/);
    const porSalir = objetosDelFoco(sinCentral, { tipo: 'envios', almacen: 'CENTRAL', lista: 'porSalir' });
    expect([...porSalir.unidades]).toEqual(['A-02']);
    expect(porSalir.etiqueta).toBe('1 envío por salir de Central en las próximas 4 h');
  });
  it('envíos entregados: ya no están en el mapa y la etiqueta lo dice', () => {
    const entregada = { ...fraccion('A-02'), codigo: '#0999', pedido: '#0999', estado: 'ENTREGADA' as const, llegada: new Date(datos.reloj.getTime() - 1_200_000) };
    const o = objetosDelFoco({ ...datos, entregadosRecientes: [{ ...datos.pedidos['#1002'], codigo: '#0999', fracciones: [entregada] }] }, { tipo: 'envios', almacen: 'CENTRAL', lista: 'entregadas' });
    expect(o.dibujados).toBe(0);
    expect(o.etiqueta).toBe('1 envío entregado desde Central en las últimas 4 h · 1 no está en el mapa');
  });
  it('un almacén sin envíos no falla', () => {
    const o = objetosDelFoco(datos, { tipo: 'envios', almacen: 'INTERMEDIO_1', lista: 'porSalir' });
    expect(o.unidades.size).toBe(0);
    expect(o.etiqueta).toBe('0 envíos por salir de Intermedio 1 en las próximas 4 h');
  });
  it('mismoFoco compara tipo y valor', () => {
    expect(mismoFoco({ tipo: 'envios', almacen: 'CENTRAL', lista: 'porSalir' }, { tipo: 'envios', almacen: 'CENTRAL', lista: 'porSalir' })).toBe(true);
    expect(mismoFoco({ tipo: 'envios', almacen: 'CENTRAL', lista: 'porSalir' }, { tipo: 'envios', almacen: 'CENTRAL', lista: 'enCamino' })).toBe(false);
    expect(mismoFoco({ tipo: 'envios', almacen: 'CENTRAL', lista: 'porSalir' }, { tipo: 'envios', almacen: 'INTERMEDIO_1', lista: 'porSalir' })).toBe(false);
    expect(mismoFoco(criticos, { tipo: 'holgura', nivel: 'ROJO' })).toBe(true);
    expect(mismoFoco(criticos, { tipo: 'holgura', nivel: 'AMBAR' })).toBe(false);
    expect(mismoFoco(null, criticos)).toBe(false);
  });
  it.each<[TotalDeEstado, ReturnType<typeof listaDelFoco>]>([
    [{ tipo: 'holgura', nivel: 'ROJO' }, { pestana: 'pedidos', filtro: 'CRITICOS' }],
    [{ tipo: 'holgura', nivel: 'AMBAR' }, { pestana: 'pedidos', filtro: 'AJUSTADOS' }],
    [{ tipo: 'holgura', nivel: 'VERDE' }, { pestana: 'pedidos', filtro: 'HOLGADOS' }],
    [{ tipo: 'pedidos', estado: 'En espera' }, { pestana: 'pedidos', filtro: 'EN_ESPERA' }],
    [{ tipo: 'pedidos', estado: 'En tránsito' }, { pestana: 'pedidos', filtro: 'EN_CAMINO' }],
    [{ tipo: 'pedidos', estado: 'Entregado' }, { pestana: 'pedidos', filtro: 'ENTREGADOS_4H' }],
    [{ tipo: 'unidades', estado: 'DISPONIBLE' }, { pestana: 'flota', filtro: 'DISPONIBLE' }],
  ])('cada total tiene su lista (%o)', (foco, lista) => expect(listaDelFoco(foco)).toEqual(lista));
});
