// @vitest-environment jsdom
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prepararEntornoMapa } from '../../test/rubrica/escenario'
import { renderConDatos } from '../../test/rubrica/montaje'
import { GridMap } from './GridMap'

beforeEach(() => prepararEntornoMapa())
afterEach(cleanup)

const montar = (acotada: boolean) =>
  renderConDatos(
    <GridMap
      unidades={[]}
      destinos={[]}
      bloqueos={[]}
      seleccion={null}
      riesgo={{ rojo: 0, ambar: 0 }}
      onSeleccionar={() => {}}
      onAbrirIncidencias={() => {}}
      acotada={acotada}
    />,
  )

describe('GridMap · lienzo según la pantalla', () => {
  it('el mapa de Operación aplica los ajustes del tema oscuro y su territorio lleva el lienzo del tema', () => {
    const { container } = montar(true)
    const svg = container.querySelector('svg.absolute')
    expect(svg).toBeTruthy()
    expect(svg!.classList.contains('lienzo-mapa')).toBe(true)
    // Fuera de la ciudad va un marco de otro color; el territorio lleva el lienzo del tema.
    expect(container.querySelector('div.relative.bg-fuera-mapa')).toBeTruthy()
    expect(container.querySelector('rect[data-territorio]')!.classList.contains('fill-lienzo-mapa')).toBe(true)
  })
  it('sin acotar (Simulación) se ve como antes: superficie del tema y ajustes oscuros del lienzo', () => {
    const { container } = montar(false)
    expect(container.querySelector('svg.absolute')!.classList.contains('lienzo-mapa')).toBe(true)
    expect(container.querySelector('div.relative.bg-superficie')).toBeTruthy()
    expect(container.querySelector('div.relative.bg-fuera-mapa')).toBeNull()
  })
})
