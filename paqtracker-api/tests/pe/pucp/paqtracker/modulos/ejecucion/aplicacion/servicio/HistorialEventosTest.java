package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Pruebas del historial de eventos que se entrega a quien abre una ejecucion tarde.
 */
class HistorialEventosTest {

    @Test
    void recientes_eventosDesordenados_vuelvenDelMasRecienteAlMasAntiguo() {
        HistorialEventos historial = new HistorialEventos(10);
        historial.agregar(evento("a", 300));
        historial.agregar(evento("b", 100));
        historial.agregar(evento("c", 200));

        assertEquals(List.of("a", "c", "b"), ids(historial.recientes()));
    }

    @Test
    void recientes_mismoInstante_elUltimoDifundidoVaPrimero() {
        HistorialEventos historial = new HistorialEventos(10);
        historial.agregar(evento("bloqueo-iniciado", 100));
        historial.agregar(evento("bloqueo-levantado", 100));

        assertEquals(List.of("bloqueo-levantado", "bloqueo-iniciado"), ids(historial.recientes()));
    }

    @Test
    void agregar_superaLaCapacidad_descartaElMasAntiguo() {
        HistorialEventos historial = new HistorialEventos(2);
        historial.agregar(evento("a", 1));
        historial.agregar(evento("b", 2));
        historial.agregar(evento("c", 3));

        assertEquals(List.of("c", "b"), ids(historial.recientes()));
    }

    @Test
    void constructor_capacidadNoPositiva_lanzaExcepcion() {
        assertThrows(IllegalArgumentException.class, () -> new HistorialEventos(0));
    }

    private static MensajeEventoEjecucion evento(String id, long instanteMs) {
        return new MensajeEventoEjecucion(id, "prueba", "PEDIDO_ENTREGADO", "texto", instanteMs, Map.of());
    }

    private static List<String> ids(List<MensajeEventoEjecucion> eventos) {
        return eventos.stream().map(MensajeEventoEjecucion::id).toList();
    }
}
