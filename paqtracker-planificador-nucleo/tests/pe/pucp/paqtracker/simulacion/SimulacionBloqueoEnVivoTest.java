package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.util.Malla;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas de los bloqueos registrados en vivo: la unidad que ya salio y cuyo camino pendiente cruza el bloqueo
 * se re-traza desde su posicion. Pedidos desde las 05:00, sin refrigerio en el primer viaje. Semilla fija.
 */
class SimulacionBloqueoEnVivoTest {

    private static final int SA_MINUTOS = 30;
    private static final long SEMILLA = 7L;
    private static final int PLAZO_REGULAR = 2160;
    private static final int CINCO_AM = 300;
    private static final int REGISTRO_BLOQUEO = CINCO_AM + 10;
    private static final int DOS_DIAS = 2 * 1440;
    private static final int FILA_BLOQUEADA = 30;
    private static final int MARGEN_ESTE = 3;
    private static final int ULTIMA_COLUMNA = 69;
    private static final Nodo NORESTE = new Nodo(62, 48);

    private final List<Almacen> almacenes = ConfiguracionDominio.crearAlmacenes();

    @Test
    void avanzar_bloqueoNuevoEnElCaminoDeUnaUnidadEnRuta_laRetrazaPorFueraDelBloqueo() {
        SimulacionEnCurso simulacion = simulacionConUnPedido();
        simulacion.avanzar(CINCO_AM);
        UnidadEnTransito antes = simulacion.getUnidadesEnTransito().get(0);
        Bloqueo bloqueo = bloqueoSobreElCamino(antes);

        simulacion.agregarBloqueos(List.of(bloqueo));
        ResultadoPaso paso = simulacion.avanzar(REGISTRO_BLOQUEO + 1, false);

        assertEquals(1, paso.getRutasRecalculadas().size());
        UnidadEnTransito despues = simulacion.getUnidadesEnTransito().get(0);
        assertTrue(despues == paso.getRutasRecalculadas().get(0), "el recorrido nuevo reemplaza al anterior");
        assertFalse(pisaBloqueo(despues, REGISTRO_BLOQUEO + 1, bloqueo.getNodosBloqueados()),
                "el camino pendiente ya no debe pasar por el bloqueo");
        assertEquals(antes.getRuta().getSecuencia(), despues.getRuta().getSecuencia());
        assertTrue(despues.getLibreEn() >= antes.getLibreEn(), "rodear el bloqueo no acorta la ruta");
    }

    @Test
    void simular_bloqueoNuevoEnElCamino_entregaATiempoSinCruzarlo() {
        SimulacionEnCurso simulacion = simulacionConUnPedido();
        simulacion.avanzar(CINCO_AM);
        simulacion.agregarBloqueos(List.of(bloqueoSobreElCamino(simulacion.getUnidadesEnTransito().get(0))));

        for (int instante = REGISTRO_BLOQUEO + 1; instante <= CINCO_AM + DOS_DIAS; instante += SA_MINUTOS) {
            simulacion.avanzar(instante);
        }
        simulacion.cerrar(CINCO_AM + DOS_DIAS);

        assertEquals(20, simulacion.getResultado().getProductosEntregados());
        assertEquals(0, simulacion.getResultado().getTotalIncumplimientos());
    }

    @Test
    void avanzar_bloqueoLejosDelCamino_noRetrazaNinguna() {
        SimulacionEnCurso simulacion = simulacionConUnPedido();
        simulacion.avanzar(CINCO_AM);
        UnidadEnTransito antes = simulacion.getUnidadesEnTransito().get(0);

        simulacion.agregarBloqueos(List.of(new Bloqueo(0, DOS_DIAS, Malla.nodosDeTramo(1, 1, 1, 5))));
        ResultadoPaso paso = simulacion.avanzar(REGISTRO_BLOQUEO + 1, false);

        assertTrue(paso.getRutasRecalculadas().isEmpty());
        assertTrue(antes == simulacion.getUnidadesEnTransito().get(0));
    }

    private SimulacionEnCurso simulacionConUnPedido() {
        Pedido pedido = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_REGULAR);
        Orquestador orquestador = new Orquestador(almacenes,
                ConfiguracionDominio.crearFlota(almacenes.get(0), 1, 0, 0), List.of(pedido), List.of(), new Malla(),
                SA_MINUTOS, ConfiguracionDominio.TIEMPO_SERVICIO_MINUTOS, PLAZO_REGULAR, 0, SEMILLA);
        return orquestador.iniciar(false);
    }

    /**
     * Bloquea la fila 30 desde el borde oeste hasta pasar el punto donde la unidad la cruza: el camino original
     * la pisa y queda paso por el este.
     */
    private static Bloqueo bloqueoSobreElCamino(UnidadEnTransito transito) {
        int cruce = transito.getTramos().stream().filter(Tramo::esEntrega).flatMap(tramo -> nodos(tramo).stream())
                .filter(nodo -> nodo.getY() == FILA_BLOQUEADA).mapToInt(Nodo::getX).findFirst().orElseThrow();
        int fin = Math.min(ULTIMA_COLUMNA - 1, cruce + MARGEN_ESTE);
        return new Bloqueo(0, DOS_DIAS, Malla.nodosDeTramo(0, FILA_BLOQUEADA, fin, FILA_BLOQUEADA));
    }

    private static boolean pisaBloqueo(UnidadEnTransito transito, int desde, Set<Long> nodos) {
        return transito.getTramos().stream().filter(tramo -> tramo.getLlegada() > desde)
                .flatMap(tramo -> nodos(tramo).stream())
                .anyMatch(nodo -> nodos.contains(Malla.codificar(nodo.getX(), nodo.getY())));
    }

    /** Cada nodo del camino del tramo, que solo guarda sus vertices. */
    private static List<Nodo> nodos(Tramo tramo) {
        List<Nodo> vertices = tramo.getCamino();
        List<Nodo> nodos = new ArrayList<>();
        for (int i = 0; i + 1 < vertices.size(); i++) {
            Nodo desde = vertices.get(i);
            Nodo hasta = vertices.get(i + 1);
            int pasos = desde.distanciaManhattan(hasta);
            for (int paso = 0; paso <= pasos; paso++) {
                nodos.add(new Nodo(desde.getX() + Integer.signum(hasta.getX() - desde.getX()) * paso,
                        desde.getY() + Integer.signum(hasta.getY() - desde.getY()) * paso));
            }
        }
        nodos.addAll(vertices);
        return nodos;
    }
}
