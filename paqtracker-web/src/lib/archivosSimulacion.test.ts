import { describe, expect, it } from 'vitest';
import { LIMITE_BYTES, filtrarPorTipo, mesesTexto, prepararArchivos, resumenCola, type ItemArchivo } from './archivosSimulacion';

const archivo = (nombre: string, contenido = 'x') => new File([contenido], nombre);
const grande = (nombre: string) => Object.defineProperty(archivo(nombre), 'size', { value: LIMITE_BYTES + 1 });
const listo = (mes: string, nombre = `ventas.${mes}.txt`): ItemArchivo => ({
  id: `listo-${mes}`, archivo: archivo(nombre), nombre, mes, estado: 'listo', registros: 1, lineasInvalidas: [], lote: 'corrida-abc',
});

describe('prepararArchivos · pedidos y bloqueos (uno por mes)', () => {
  it('toma el mes del nombre y ordena por mes', () => {
    const { items } = prepararArchivos('pedidos', [archivo('ventas.202604.txt'), archivo('ventas.202603.txt')], [], null);

    expect(items.map((i) => [i.nombre, i.mes, i.estado])).toEqual([
      ['ventas.202603.txt', '202603', 'en-cola'],
      ['ventas.202604.txt', '202604', 'en-cola'],
    ]);
  });

  it('un bloqueo con mes corto (bloqueo.2603.txt) es de 202603', () => {
    const { items } = prepararArchivos('bloqueos', [archivo('bloqueo.2603.txt')], [], null);

    expect(items[0].mes).toBe('202603');
  });

  it('un archivo suelto sin mes en el nombre toma el mes de la fecha de inicio, solo si no hay otros', () => {
    expect(prepararArchivos('pedidos', [archivo('ventas.txt')], [], '202603').items[0]).toMatchObject({ mes: '202603', estado: 'en-cola' });
    expect(prepararArchivos('pedidos', [archivo('ventas.txt')], [listo('202604')], '202603').items[0].estado).toBe('error');
    expect(prepararArchivos('pedidos', [archivo('ventas.txt'), archivo('otro.txt')], [], '202603').items.every((i) => i.estado === 'error')).toBe(true);
  });

  it('sin mes reconocible, queda con error y dice cómo nombrarlo', () => {
    const { items } = prepararArchivos('pedidos', [archivo('datos.txt')], [], null);

    expect(items[0]).toMatchObject({ estado: 'error', mes: '' });
    expect(items[0].motivo).toBe('No se reconoce el mes de "datos.txt". Ponle el mes al nombre del archivo, por ejemplo ventas.202603.txt.');
  });

  it('un mes repetido, ya subido o elegido dos veces, queda con error sin enviarse', () => {
    const { items } = prepararArchivos('pedidos', [archivo('ventas.202603.txt'), archivo('copia.202603.txt'), archivo('ventas.202604.txt')], [listo('202604')], null);

    expect(items.map((i) => i.estado)).toEqual(['en-cola', 'error', 'error']);
    expect(items[1].motivo).toBe('Ya hay un archivo de pedidos del mes 202603 para esta simulación.');
    expect(items[2].motivo).toBe('Ya hay un archivo de pedidos del mes 202604 para esta simulación.');
  });

  it('un archivo con error de una vez anterior no ocupa su mes', () => {
    const conError: ItemArchivo = { ...listo('202603'), estado: 'error', lote: null, motivo: 'x' };

    expect(prepararArchivos('pedidos', [archivo('ventas.202603.txt')], [conError], null).items[0].estado).toBe('en-cola');
  });

  it('rechaza lo que no es .txt, lo vacío y lo que pasa del límite del servidor', () => {
    const { items } = prepararArchivos('pedidos', [archivo('ventas.202601.csv'), archivo('ventas.202602.txt', ''), grande('ventas.202603.txt')], [], null);

    expect(items.map((i) => i.motivo)).toEqual([
      'No es un archivo .txt.',
      'El archivo está vacío.',
      'Pesa más de 20 MB, el máximo que admite el servidor.',
    ]);
  });
});

describe('prepararArchivos · mantenimiento (se distingue por nombre)', () => {
  it('rechaza un nombre ya subido y no pide mes', () => {
    const subido: ItemArchivo = { ...listo('', 'mant.a.txt'), mes: '' };
    const { items } = prepararArchivos('mantenimiento', [archivo('mant.a.txt'), archivo('mant.b.txt')], [subido], null);

    expect(items.map((i) => i.estado)).toEqual(['error', 'en-cola']);
    expect(items[0].motivo).toBe('Ya subiste "mant.a.txt" para esta simulación.');
  });
});

describe('filtrarPorTipo', () => {
  it('se queda con los archivos del tipo y cuenta los que ignora', () => {
    const elegidos = [archivo('ventas.202603.txt'), archivo('bloqueo.2603.txt'), archivo('mant.preventivo.txt'), archivo('notas.docx')];

    expect(filtrarPorTipo('pedidos', elegidos)).toEqual({ coinciden: [elegidos[0]], ignorados: 3 });
    expect(filtrarPorTipo('bloqueos', elegidos).coinciden).toEqual([elegidos[1]]);
    expect(filtrarPorTipo('mantenimiento', elegidos).coinciden).toEqual([elegidos[2]]);
  });
});

describe('resumenCola y mesesTexto', () => {
  it('cuenta listos, errores y pendientes', () => {
    const items: ItemArchivo[] = [
      listo('202601'), listo('202602'),
      { ...listo('202603'), estado: 'error' }, { ...listo('202604'), estado: 'subiendo' }, { ...listo('202605'), estado: 'en-cola' },
    ];

    expect(resumenCola(items)).toEqual({ total: 5, listos: 2, errores: 1, pendientes: 2 });
  });

  it('lista hasta 6 meses y, con más, el rango', () => {
    expect(mesesTexto(['202603'])).toBe('mes 202603');
    expect(mesesTexto(['202603', '202604'])).toBe('meses 202603, 202604');
    const sesenta = Array.from({ length: 60 }, (_, i) => `${2026 + Math.floor(i / 12)}${String((i % 12) + 1).padStart(2, '0')}`);
    expect(mesesTexto(sesenta)).toBe('60 meses, de 202601 a 203012');
  });
});
