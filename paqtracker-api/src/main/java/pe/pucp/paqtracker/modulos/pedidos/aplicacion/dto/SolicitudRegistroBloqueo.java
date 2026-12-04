package pe.pucp.paqtracker.modulos.pedidos.aplicacion.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Bloqueo ingresado a mano en la operacion dia a dia. La vigencia va en fecha y hora reales; los vertices forman
 * una polilinea de segmentos horizontales o verticales, como en el archivo del curso.
 *
 * @param inicioMs inicio de la vigencia (epoch ms); si ya paso, el bloqueo rige desde ahora
 * @param finMs    fin de la vigencia (epoch ms); debe ser futuro y posterior al inicio
 * @param puntos   vertices de la polilinea, al menos dos
 */
public record SolicitudRegistroBloqueo(@NotNull Long inicioMs, @NotNull Long finMs,
                                       @NotNull @Size(min = 2) List<@NotNull @Valid PuntoBloqueo> puntos) {
}
