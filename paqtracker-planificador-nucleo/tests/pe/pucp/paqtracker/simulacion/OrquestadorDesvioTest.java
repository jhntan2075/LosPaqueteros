package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.util.Malla;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas del desvio de unidades en ruta hacia pedidos urgentes (prueba OpeDiaDia del curso, 28-11-2026).
 * Los pedidos se registran desde las 05:00, cuando ningun refrigerio cae en los primeros viajes. Semilla fija.
 */
class OrquestadorDesvioTest {

    private static final int SA_MINUTOS = 30;
    private static final long SEMILLA = 7L;
    private static final int PLAZO_REGULAR = 2160;
    private static final int PLAZO_CORTO = 240;
    private static final int CINCO_AM = 300;
    private static final int DOS_DIAS = 2 * 1440;
    private static final Nodo NORESTE = new Nodo(62, 48);
    private static final Nodo NOROESTE = new Nodo(5, 48);

    private final List<Almacen> almacenes = ConfiguracionDominio.crearAlmacenes();

    @Test
    void avanzar_pedidoUrgenteSinUnidadLibre_desviaLaUnidadEnRutaYCedeLaEntregaHolgada() {
        Pedido regular = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_REGULAR);
        Pedido urgente = new Pedido(2, NOROESTE, 20, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);
        SimulacionEnCurso simulacion = orquestador(flota(1, 0, 0), new Malla(), true, regular, urgente)
                .iniciar(false);

        simulacion.avanzar(CINCO_AM);
        ResultadoPaso paso = simulacion.avanzar(CINCO_AM + SA_MINUTOS);

        assertEquals(1, paso.getDesvios().size());
        Desvio desvio = paso.getDesvios().get(0);
        assertEquals(urgente.getId(), desvio.tomada().getIdPedido());
        assertEquals(20, desvio.tomada().getCantidad());
        assertEquals(1, desvio.cedidas().size());
        assertEquals(regular.getId(), desvio.cedidas().get(0).getIdPedido());
        assertTrue(simulacion.getCola().isEmpty(), "el pedido urgente ya no espera en la cola");
        int llegada = desvio.recorrido().llegadasPorEntrega().get(desvio.tomada());
        assertTrue(llegada <= urgente.getHoraLimite(), "el pedido urgente debe llegar a tiempo");
    }

    @Test
    void simular_pedidoUrgenteSinUnidadLibre_loEntregaATiempoYLuegoReentregaElCedido() {
        Pedido regular = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_REGULAR);
        Pedido urgente = new Pedido(2, NOROESTE, 20, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);

        ResultadoSimulacion resultado = orquestador(flota(1, 0, 0), new Malla(), true, regular, urgente)
                .simular(CINCO_AM + DOS_DIAS);

        assertFalse(resultado.getColapso().isPresent());
        assertEquals(0, resultado.getTotalIncumplimientos());
        assertEquals(40, resultado.getProductosEntregados());
        assertEquals(1, resultado.getPedidosDesviados());
        assertEquals(1, resultado.getUnidadesDesviadas());
    }

    @Test
    void simular_desvioApagado_elPedidoUrgenteLlegaTarde() {
        Pedido regular = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_REGULAR);
        Pedido urgente = new Pedido(2, NOROESTE, 20, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);

        ResultadoSimulacion resultado = orquestador(flota(1, 0, 0), new Malla(), false, regular, urgente)
                .simular(CINCO_AM + DOS_DIAS);

        assertTrue(resultado.getColapso().isPresent());
        assertEquals(0, resultado.getPedidosDesviados());
    }

    @Test
    void avanzar_cargaABordoTambienUrgente_noLaCede() {
        Pedido primero = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_CORTO);
        Pedido segundo = new Pedido(2, NOROESTE, 20, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);
        SimulacionEnCurso simulacion = orquestador(flota(1, 0, 0), new Malla(), true, primero, segundo)
                .iniciar(false);

        simulacion.avanzar(CINCO_AM);
        ResultadoPaso paso = simulacion.avanzar(CINCO_AM + SA_MINUTOS);

        assertTrue(paso.getDesvios().isEmpty());
        assertEquals(1, simulacion.getCola().size());
    }

    @Test
    void avanzar_pedidoMayorQueLaCargaDeUnaUnidad_loCubrenVariasUnidadesEnRuta() {
        Pedido regular = new Pedido(1, NORESTE, 48, CINCO_AM, PLAZO_REGULAR);
        Pedido urgente = new Pedido(2, NOROESTE, 40, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);
        SimulacionEnCurso simulacion = orquestador(flota(2, 0, 0), new Malla(), true, regular, urgente)
                .iniciar(false);

        simulacion.avanzar(CINCO_AM);
        ResultadoPaso paso = simulacion.avanzar(CINCO_AM + SA_MINUTOS);

        assertEquals(2, paso.getDesvios().size());
        assertEquals(40, paso.getDesvios().stream().mapToInt(desvio -> desvio.tomada().getCantidad()).sum());
        assertTrue(simulacion.getCola().isEmpty());
    }

    @Test
    void avanzar_ningunaUnidadEnRutaCubreTodoElPedido_noDesviaNinguna() {
        // Solo 20 paquetes a bordo para un pedido urgente de 40: no se desvia para cubrir una parte.
        Pedido regular = new Pedido(1, NORESTE, 20, CINCO_AM, PLAZO_REGULAR);
        Pedido urgente = new Pedido(2, NOROESTE, 40, CINCO_AM + SA_MINUTOS, PLAZO_CORTO);
        SimulacionEnCurso simulacion = orquestador(flota(1, 0, 0), new Malla(), true, regular, urgente)
                .iniciar(false);

        simulacion.avanzar(CINCO_AM);
        ResultadoPaso paso = simulacion.avanzar(CINCO_AM + SA_MINUTOS);

        assertTrue(paso.getDesvios().isEmpty());
    }

    /**
     * Las dos rondas de la prueba OpeDiaDia con la flota por defecto y el bloqueo junto al central: la ronda 1
     * (16 pedidos de 90 al noreste, 36 h) se lleva casi toda la flota; la ronda 2 (16 pedidos de 70 al noroeste,
     * 4 h) llega cuando las unidades ya recorrieron varios kilometros.
     */
    @Test
    void simular_rondasDeLaPruebaOpeDiaDia_desviaUnidadesYMejoraLaRondaUrgente() {
        Map<Integer, Integer> tardeConDesvio = new HashMap<>();
        ResultadoSimulacion conDesvio = simularRondas(true, tardeConDesvio);
        Map<Integer, Integer> tardeSinDesvio = new HashMap<>();
        ResultadoSimulacion sinDesvio = simularRondas(false, tardeSinDesvio);

        assertTrue(conDesvio.getUnidadesDesviadas() > 0, "alguna unidad en ruta debe cambiar de destino");
        assertTrue(tardeConDesvio.size() < tardeSinDesvio.size(),
                "con desvio deben llegar tarde menos pedidos de la ronda 2: " + tardeConDesvio.size()
                        + " contra " + tardeSinDesvio.size());
        assertEquals(sinDesvio.getProductosEntregados(), conDesvio.getProductosEntregados(),
                "las entregas cedidas deben volver a salir y entregarse");
    }

    private ResultadoSimulacion simularRondas(boolean desvio, Map<Integer, Integer> tardeRonda2) {
        int ronda2 = CINCO_AM + 2 * SA_MINUTOS;
        List<Pedido> pedidos = new ArrayList<>();
        for (int i = 0; i < 16; i++) {
            pedidos.add(new Pedido(i + 1, new Nodo(62 + i % 8, i < 8 ? 47 : 49), 90, CINCO_AM, PLAZO_REGULAR));
            pedidos.add(new Pedido(i + 101, new Nodo(1 + i % 8, i < 8 ? 47 : 49), 70, ronda2, PLAZO_CORTO));
        }
        Malla malla = new Malla(List.of(new Bloqueo(0, DOS_DIAS, Malla.nodosDeTramo(23, 17, 28, 17))));
        Orquestador orquestador = orquestador(ConfiguracionDominio.crearFlota(almacenes.get(0)), malla, desvio,
                pedidos.toArray(new Pedido[0]));
        SimulacionEnCurso simulacion = orquestador.iniciar(false);
        Map<Integer, Integer> limites = new HashMap<>();
        pedidos.forEach(pedido -> limites.put(pedido.getId(), pedido.getHoraLimite()));
        for (int instante = 0; instante <= CINCO_AM + DOS_DIAS; instante += SA_MINUTOS) {
            for (Tramo tramo : simulacion.avanzar(instante).getEntregasCompletadas()) {
                if (tramo.getIdPedido() > 100 && tramo.getLlegada() > limites.get(tramo.getIdPedido())) {
                    tardeRonda2.merge(tramo.getIdPedido(), 1, Integer::sum);
                }
            }
        }
        simulacion.cerrar(CINCO_AM + DOS_DIAS);
        return simulacion.getResultado();
    }

    private Orquestador orquestador(List<Vehiculo> flota, Malla malla, boolean desvio, Pedido... pedidos) {
        Orquestador orquestador = new Orquestador(almacenes, flota, List.of(pedidos), List.of(), malla,
                SA_MINUTOS, ConfiguracionDominio.TIEMPO_SERVICIO_MINUTOS, PLAZO_REGULAR, 0, SEMILLA);
        orquestador.fijarDesvioEnRuta(desvio);
        return orquestador;
    }

    private List<Vehiculo> flota(int autos, int motos, int bicicletas) {
        return ConfiguracionDominio.crearFlota(almacenes.get(0), autos, motos, bicicletas);
    }
}
