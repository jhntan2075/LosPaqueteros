package pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * Vertice de la polilinea de un bloqueo. El limite superior de la malla se revisa contra la configuracion del
 * dominio al registrar el bloqueo.
 *
 * @param x coordenada horizontal, en km
 * @param y coordenada vertical, en km
 */
public record PuntoBloqueo(@NotNull @Min(0) Integer x, @NotNull @Min(0) Integer y) {
}
