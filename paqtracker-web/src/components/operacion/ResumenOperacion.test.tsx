// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { datosRubrica } from '../../test/rubrica/escenario';
import { renderConDatos } from '../../test/rubrica/montaje';
import { ResumenOperacion } from './ResumenOperacion';

// Pestaña Resumen del panel de Operación: además de entregas y flota, trae el tiempo promedio de entrega y la
// distancia recorrida, que antes estaban solo en la pestaña Métricas.

afterEach(cleanup);

const conIndicadores = (cambios: Partial<ReturnType<typeof datosRubrica>['indicadores']>) => {
  const datos = datosRubrica();
  return { ...datos, indicadores: { ...datos.indicadores, ...cambios } };
};

describe('ResumenOperacion', () => {
  it('muestra el tiempo promedio de entrega y la distancia recorrida', () => {
    const datos = conIndicadores({ tiempoPromedioEntregaMinutos: 95.4, distanciaTotalKm: 1234.6, replanificaciones: 12 });
    datos.resumen = { ...datos.resumen, entregados: 8 };

    renderConDatos(<ResumenOperacion onSeleccionar={() => {}} />, datos);

    expect(screen.getByText('Tiempo promedio de entrega').closest('div')?.parentElement?.textContent).toContain('95 min');
    expect(screen.getByText('Sobre 8 entregados')).toBeTruthy();
    expect(screen.getByText('Distancia recorrida').closest('div')?.parentElement?.textContent).toMatch(/1.?235 km/);
    expect(screen.getByText('En 12 planificaciones')).toBeTruthy();
  });

  it('sin entregas no inventa un tiempo promedio', () => {
    const datos = conIndicadores({ tiempoPromedioEntregaMinutos: 0 });
    datos.resumen = { ...datos.resumen, entregados: 0 };

    renderConDatos(<ResumenOperacion onSeleccionar={() => {}} />, datos);

    expect(screen.getByText('Tiempo promedio de entrega').closest('div')?.parentElement?.textContent).toContain('—');
    expect(screen.getByText('Aún sin entregas')).toBeTruthy();
  });
});
