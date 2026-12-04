package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Entrega;
import java.util.List;

/**
 * Desvio de una unidad en ruta hacia un pedido urgente de la cola, que entrega con la carga que ya lleva.
 * Las entregas que cede para hacerle espacio vuelven a planificarse.
 *
 * @param instante  instante del paso que decidio el desvio
 * @param recorrido recorrido completo de la unidad, ya con el desvio: lo hecho y, desde el punto, lo nuevo
 * @param tomada    porcion del pedido urgente que la unidad entrega
 * @param cedidas   entregas que la unidad deja de llevar, con el identificador con que vuelven a planificarse
 */
public record Desvio(int instante, UnidadEnTransito recorrido, Entrega tomada, List<Entrega> cedidas) {

    /**
     * Copia la lista de entregas cedidas para que el registro sea inmutable.
     */
    public Desvio {
        cedidas = List.copyOf(cedidas);
    }
}
