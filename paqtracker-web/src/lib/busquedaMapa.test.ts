import { describe, expect, it } from 'vitest';
import type { DestinoMapa } from '../components/map/GridMap';
import { datosRubrica } from '../test/rubrica/escenario';
import { coincidenciaExacta, filtrarOpciones, opcionesBusqueda } from './busquedaMapa';

const destinos: DestinoMapa[] = [
  { pedido: '#1001', destino: { x: 27, y: 24 }, nivel: 'VERDE', holgura: '02:00', unidad: 'A-01' },
  { pedido: '#1002', destino: { x: 50, y: 27 }, nivel: 'ROJO', holgura: '-00:10', unidad: 'M-01' },
  // Un pedido fraccionado aparece una vez por unidad: la opción es única.
  { pedido: '#1002', destino: { x: 50, y: 27 }, nivel: 'ROJO', holgura: '10 min', unidad: 'A-01' },
];
const opciones = opcionesBusqueda(destinos, datosRubrica().flota);

describe('opcionesBusqueda', () => {
  it('arma una opción por pedido distinto, por unidad y por almacén', () => {
    expect(opciones.filter((o) => o.tipo === 'pedido').map((o) => o.codigo)).toEqual(['#1001', '#1002']);
    expect(opciones.filter((o) => o.tipo === 'vehiculo')).toHaveLength(4);
    expect(opciones.filter((o) => o.tipo === 'almacen').map((o) => o.codigo)).toEqual(['CENTRAL', 'INTERMEDIO_1', 'INTERMEDIO_2']);
  });
  it('describe cada tipo en el detalle', () => {
    // La holgura de una parada es el margen con el que llega la unidad, no lo que falta para la hora límite.
    expect(opciones.find((o) => o.codigo === '#1001')?.detalle).toBe('Pedido · llega 2 h antes · A-01');
    expect(opciones.find((o) => o.codigo === '#1002')?.detalle).toBe('Pedido · llega 10 min tarde · M-01');
    expect(opciones.find((o) => o.codigo === 'A-01')?.detalle).toMatch(/^Auto · .+ · 20\/24$/);
    expect(opciones.find((o) => o.codigo === 'CENTRAL')).toMatchObject({ etiqueta: 'Central', detalle: 'Almacén' });
  });
});

describe('filtrarOpciones', () => {
  it('ignora mayúsculas y pone primero las que empiezan con el término', () => {
    const resultado = filtrarOpciones(opciones, 'a-0');
    expect(resultado[0].codigo).toBe('A-01');
    expect(resultado.every((o) => o.tipo === 'vehiculo')).toBe(true);
  });
  it('encuentra los dos almacenes intermedios', () => {
    expect(filtrarOpciones(opciones, 'interm').map((o) => o.codigo)).toEqual(['INTERMEDIO_1', 'INTERMEDIO_2']);
  });
  it('encuentra por el nombre corto del almacén y sin tildes', () => {
    expect(filtrarOpciones(opciones, 'int. 2').map((o) => o.codigo)).toEqual(['INTERMEDIO_2']);
    expect(filtrarOpciones(opciones, 'CÉNTRAL').map((o) => o.codigo)).toEqual(['CENTRAL']);
  });
  it('un término vacío devuelve []', () => {
    expect(filtrarOpciones(opciones, '')).toEqual([]);
    expect(filtrarOpciones(opciones, '   ')).toEqual([]);
  });
  it('respeta el límite', () => {
    expect(filtrarOpciones(opciones, '-', 2)).toHaveLength(2);
  });
});

describe('coincidenciaExacta', () => {
  it('un pedido sin "#" se normaliza', () => {
    expect(coincidenciaExacta(opciones, '1002')?.codigo).toBe('#1002');
    expect(coincidenciaExacta(opciones, '#1001')?.codigo).toBe('#1001');
  });
  it('una unidad por código exacto, sin importar mayúsculas', () => {
    expect(coincidenciaExacta(opciones, 'm-01')?.codigo).toBe('M-01');
    expect(coincidenciaExacta(opciones, 'm-0')).toBeUndefined();
  });
  it('un almacén por id, nombre o nombre corto', () => {
    expect(coincidenciaExacta(opciones, 'central')?.codigo).toBe('CENTRAL');
    expect(coincidenciaExacta(opciones, 'Intermedio 2')?.codigo).toBe('INTERMEDIO_2');
    expect(coincidenciaExacta(opciones, 'int. 1')?.codigo).toBe('INTERMEDIO_1');
    expect(coincidenciaExacta(opciones, 'INTERMEDIO_1')?.codigo).toBe('INTERMEDIO_1');
  });
  it('sin coincidencia devuelve undefined', () => {
    expect(coincidenciaExacta(opciones, 'zzz')).toBeUndefined();
    expect(coincidenciaExacta(opciones, '')).toBeUndefined();
  });
});
