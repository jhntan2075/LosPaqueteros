package pe.pucp.paqtracker.util;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Bloqueo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import org.junit.jupiter.api.Test;
import java.util.ArrayList;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas unitarias de la Malla: distancia con y sin bloqueos, y equivalencia
 * de la cache por tramos de tiempo con el calculo directo.
 */
class MallaTest {

    private static final int INICIO = 1000;
    private static final int FIN = 2000;

    /** Una bicicleta tarda 25 minutos en recorrer los 5 km hasta x=30: sale 10 minutos antes del cambio. */
    private static final int MINUTOS_ANTES_DEL_BLOQUEO = 10;

    @Test
    void distancia_sinBloqueos_retornaManhattan() {
        Malla malla = new Malla();

        assertEquals(29, malla.distancia(new Nodo(27, 14), new Nodo(40, 30), 0));
    }

    @Test
    void distancia_bloqueoFueraDeVigencia_retornaManhattan() {
        Malla malla = new Malla(List.of(bloqueoVertical(30)));

        assertEquals(20, malla.distancia(new Nodo(25, 20), new Nodo(35, 30), FIN + 1));
    }

    @Test
    void distancia_bloqueoVigenteEnElCamino_rodeaYEsMayorQueManhattan() {
        Malla malla = new Malla(List.of(bloqueoVertical(30)));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);

        int conBloqueo = malla.distancia(origen, destino, INICIO);

        assertTrue(conBloqueo > origen.distanciaManhattan(destino),
                "deberia rodear, pero dio " + conBloqueo);
    }

    @Test
    void distancia_mismoInstanteDosVeces_devuelveElMismoValor() {
        Malla malla = new Malla(List.of(bloqueoVertical(30)));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);

        int primera = malla.distancia(origen, destino, INICIO);
        int segunda = malla.distancia(origen, destino, INICIO);

        assertEquals(primera, segunda);
    }

    @Test
    void distancia_alCruzarElFinDelBloqueo_dejaDeRodear() {
        Malla malla = new Malla(List.of(bloqueoVertical(30)));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);

        // El mismo par de nodos, antes, durante y despues de la vigencia: la
        // cache por tramos no debe arrastrar el resultado de un tramo a otro.
        assertEquals(10, malla.distancia(origen, destino, INICIO - 1));
        assertTrue(malla.distancia(origen, destino, FIN) > 10);
        assertEquals(10, malla.distancia(origen, destino, FIN + 1));
    }

    /** Un tramo nuevo de bloqueos (simulacion hasta el colapso) se respeta aunque ya hubiera consultas. */
    @Test
    void agregarBloqueos_trasConsultar_losNuevosSeRodeanYLosAnterioresConservanSuPosicion() {
        Bloqueo previo = new Bloqueo(0, 10, Malla.nodosDeTramo(1, 1, 1, 1));
        Malla malla = new Malla(List.of(previo));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        assertEquals(10, malla.distancia(origen, destino, INICIO));

        malla.agregarBloqueos(List.of(bloqueoVertical(30)));

        assertTrue(malla.distancia(origen, destino, INICIO) > 10);
        assertEquals(List.of(previo, bloqueoVertical(30)).size(), malla.getBloqueos().size());
        assertEquals(previo, malla.getBloqueos().get(0));
    }

    @Test
    void camino_sinBloqueos_esEnLConLongitudManhattan() {
        Malla malla = new Malla();

        List<Nodo> camino = malla.camino(new Nodo(27, 14), new Nodo(40, 30), 0);

        assertEquals(List.of(new Nodo(27, 14), new Nodo(40, 14), new Nodo(40, 30)), camino);
    }

    @Test
    void camino_bloqueoParcialVigente_loRodeaConLaMismaLongitudQueLaDistancia() {
        Bloqueo bloqueo = new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(30, 0, 30, 30));
        Malla malla = new Malla(List.of(bloqueo));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);

        List<Nodo> camino = malla.camino(origen, destino, INICIO);

        assertEquals(origen, camino.get(0));
        assertEquals(destino, camino.get(camino.size() - 1));
        assertEquals(malla.distancia(origen, destino, INICIO), longitud(camino));
        for (int i = 1; i < camino.size(); i++) {
            Nodo a = camino.get(i - 1);
            Nodo b = camino.get(i);
            for (long nodo : Malla.nodosDeTramo(a.getX(), a.getY(), b.getX(), b.getY())) {
                assertFalse(bloqueo.getNodosBloqueados().contains(nodo), "el camino cruza el bloqueo");
            }
        }
    }

    @Test
    void distancia_bloqueoIniciaDuranteElViaje_loRodea() {
        Malla malla = new Malla(List.of(bloqueoParcial()));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        // La bicicleta sale antes del bloqueo y llega a x=30 cuando ya esta vigente.
        int salida = INICIO - MINUTOS_ANTES_DEL_BLOQUEO;

        int foto = malla.distancia(origen, destino, salida);
        int recorrida = malla.distancia(origen, destino, salida, bicicleta());

        assertEquals(10, foto);
        assertTrue(recorrida > 10, "deberia rodear el bloqueo que empieza en el viaje, pero dio " + recorrida);
    }

    @Test
    void distancia_bloqueoTerminaAntesDeLlegar_noDesvia() {
        Malla malla = new Malla(List.of(bloqueoParcial()));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        // Vigente al salir, pero levantado cuando la bicicleta llega a x=30.
        int salida = FIN - MINUTOS_ANTES_DEL_BLOQUEO;

        assertTrue(malla.distancia(origen, destino, salida) > 10);
        assertEquals(10, malla.distancia(origen, destino, salida, bicicleta()));
    }

    @Test
    void camino_bloqueoIniciaDuranteElViaje_noPisaNodosBloqueadosAlPasar() {
        Bloqueo bloqueo = bloqueoParcial();
        Malla malla = new Malla(List.of(bloqueo));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        Vehiculo vehiculo = bicicleta();
        int salida = INICIO - MINUTOS_ANTES_DEL_BLOQUEO;

        List<Nodo> camino = malla.camino(origen, destino, salida, vehiculo);

        assertEquals(malla.distancia(origen, destino, salida, vehiculo), longitud(camino));
        int kilometros = 0;
        for (int i = 1; i < camino.size(); i++) {
            Nodo a = camino.get(i - 1);
            Nodo b = camino.get(i);
            int pasoX = Integer.signum(b.getX() - a.getX());
            int pasoY = Integer.signum(b.getY() - a.getY());
            for (int x = a.getX() + pasoX, y = a.getY() + pasoY; ; x += pasoX, y += pasoY) {
                kilometros++;
                int instante = CalendarioTurnos.avanzarConPausa(vehiculo.getId(), salida,
                        CalculadoraTiempos.minutosDeViaje(kilometros, vehiculo.getTipo()));
                boolean bloqueado = bloqueo.estaVigente(instante)
                        && bloqueo.getNodosBloqueados().contains(Malla.codificar(x, y));
                assertFalse(bloqueado, "pisa (" + x + "," + y + ") en el minuto " + instante);
                if (x == b.getX() && y == b.getY()) {
                    break;
                }
            }
        }
    }

    @Test
    void camino_origenIgualDestino_esUnSoloNodo() {
        Malla malla = new Malla();

        assertEquals(List.of(new Nodo(5, 5)), malla.camino(new Nodo(5, 5), new Nodo(5, 5), 0));
    }

    @Test
    void distancia_consultaRepetidaConUnidad_coincideConUnaMallaNueva() {
        Malla malla = new Malla(List.of(bloqueoParcial()));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        int salida = INICIO - MINUTOS_ANTES_DEL_BLOQUEO;

        int primera = malla.distancia(origen, destino, salida, bicicleta());
        int repetida = malla.distancia(origen, destino, salida, bicicleta());
        int sinMemo = new Malla(List.of(bloqueoParcial())).distancia(origen, destino, salida, bicicleta());

        assertEquals(primera, repetida);
        assertEquals(sinMemo, repetida);
    }

    @Test
    void distancia_mismaSalidaConUnidadMasRapida_noReutilizaLaDeLaLenta() {
        Malla malla = new Malla(List.of(bloqueoParcial()));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);
        // El auto cruza x=30 antes de que empiece el bloqueo; la bicicleta no.
        int salida = INICIO - MINUTOS_ANTES_DEL_BLOQUEO;
        Vehiculo auto = new Vehiculo(0, TipoVehiculo.AUTO, new Almacen(0, new Nodo(27, 14), true, 0));

        int enBicicleta = malla.distancia(origen, destino, salida, bicicleta());
        int enAuto = malla.distancia(origen, destino, salida, auto);

        assertTrue(enBicicleta > 10, "la bicicleta deberia rodear, pero dio " + enBicicleta);
        assertEquals(10, enAuto);
    }

    @Test
    void camino_bloqueoEmpiezaDuranteElRefrigerioSobreElNodo_tomaElRefrigerioFueraDelBloqueo() {
        // Caso del 1-dic-2027: un auto del grupo 0 sale a las 01:30 y por el camino en L llega a (13,20) a las
        // 02:00, justo al empezar su refrigerio; a las 02:20 se bloquea la fila y=20 entre x=10 y x=40.
        Bloqueo fila = new Bloqueo(140, 316, Malla.nodosDeTramo(10, 20, 40, 20));
        Malla malla = new Malla(List.of(fila));
        Vehiculo auto = new Vehiculo(6, TipoVehiculo.AUTO, new Almacen(0, new Nodo(27, 14), true, 0));
        Nodo origen = new Nodo(27, 14);
        Nodo destino = new Nodo(13, 44);
        int kilometrosAntesDelRefrigerio = 20;
        int finDelRefrigerio = 180;

        List<Nodo> nodos = expandir(malla.camino(origen, destino, 90, auto));

        Nodo dondeCome = nodos.get(kilometrosAntesDelRefrigerio);
        assertFalse(malla.estaBloqueado(dondeCome, finDelRefrigerio), "toma el refrigerio en " + dondeCome);
        assertEquals(nodos.size() - 1, malla.distancia(origen, destino, 90, auto));
    }

    /** Todos los nodos del camino, kilometro a kilometro, a partir de sus vertices. */
    private static List<Nodo> expandir(List<Nodo> vertices) {
        List<Nodo> nodos = new ArrayList<>();
        nodos.add(vertices.get(0));
        for (int i = 1; i < vertices.size(); i++) {
            Nodo actual = vertices.get(i - 1);
            Nodo siguiente = vertices.get(i);
            while (!actual.equals(siguiente)) {
                actual = new Nodo(actual.getX() + Integer.signum(siguiente.getX() - actual.getX()),
                        actual.getY() + Integer.signum(siguiente.getY() - actual.getY()));
                nodos.add(actual);
            }
        }
        return nodos;
    }

    @Test
    void distancia_mismaConsultaEnOtroMinuto_noReutilizaLaAnterior() {
        Malla malla = new Malla(List.of(bloqueoParcial()));
        Nodo origen = new Nodo(25, 20);
        Nodo destino = new Nodo(35, 20);

        int duranteElBloqueo = malla.distancia(origen, destino, INICIO, bicicleta());
        int despuesDelBloqueo = malla.distancia(origen, destino, FIN + 1, bicicleta());

        assertTrue(duranteElBloqueo > 10, "deberia rodear, pero dio " + duranteElBloqueo);
        assertEquals(10, despuesDelBloqueo);
    }

    @Test
    void distancia_origenEncerradoPorBloqueos_avisaQueNoHayCaminoSinDesbordarElReloj() {
        Nodo origen = new Nodo(25, 20);
        Malla malla = new Malla(List.of(
                new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(26, 20, 26, 20)),
                new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(24, 20, 24, 20)),
                new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(25, 21, 25, 21)),
                new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(25, 19, 25, 19))));

        int distancia = malla.distancia(origen, new Nodo(35, 20), INICIO, bicicleta());

        assertFalse(Malla.hayCamino(distancia));
        assertTrue(INICIO + CalculadoraTiempos.minutosDeViaje(distancia, bicicleta()) > INICIO,
                "los minutos de viaje de un tramo sin camino no deben desbordar el reloj");
    }

    @Test
    void distancia_entregaSobreBloqueoVigenteAlSalir_daMediaVueltaYRodea() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));
        Nodo cliente = new Nodo(25, 20);

        int libre = malla.distancia(cliente, new Nodo(25, 30), INICIO + 100, bicicleta());
        int conMediaVuelta = malla.distancia(cliente, new Nodo(25, 30), INICIO + 100, bicicleta(),
                new Nodo(25, 19));

        assertEquals(10, libre);
        // Regresa a (25,19), rodea el bloqueo por x=19 o x=31 y sube: 1 + 6 + 2 + 6 + 9.
        assertEquals(24, conMediaVuelta);
    }

    @Test
    void distancia_bloqueoLevantadoAlSalir_saleLibre() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));

        int distancia = malla.distancia(new Nodo(25, 20), new Nodo(25, 30), FIN + 1, bicicleta(),
                new Nodo(25, 19));

        assertEquals(10, distancia);
    }

    @Test
    void camino_conMediaVuelta_empiezaRegresandoPorDondeEntroYMideLoMismo() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));
        Nodo cliente = new Nodo(25, 20);
        Nodo entrada = new Nodo(25, 19);

        List<Nodo> camino = malla.camino(cliente, new Nodo(25, 30), INICIO + 100, bicicleta(), entrada);

        assertEquals(cliente, camino.get(0));
        assertEquals(25, camino.get(1).getX(), "el primer segmento debe ir hacia el sur por x=25");
        assertTrue(camino.get(1).getY() < 20, "el primer segmento debe ir hacia el sur por x=25");
        assertEquals(malla.distancia(cliente, new Nodo(25, 30), INICIO + 100, bicicleta(), entrada),
                longitud(camino));
    }

    @Test
    void entradaParaMediaVuelta_destinoBloqueadoAlSalir_retornaVecinoDeLlegada() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));

        Nodo entrada = malla.entradaParaMediaVuelta(new Nodo(25, 10), new Nodo(25, 20), INICIO, bicicleta(),
                null, INICIO + 200);

        assertEquals(new Nodo(25, 19), entrada);
    }

    @Test
    void entradaParaMediaVuelta_llegaPorCaminoEnLAntesDelBloqueo_retornaUltimoPasoDeLaL() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));

        Nodo entrada = malla.entradaParaMediaVuelta(new Nodo(20, 10), new Nodo(25, 20), INICIO - 200,
                bicicleta(), null, INICIO + 10);

        assertEquals(new Nodo(25, 19), entrada);
    }

    @Test
    void entradaParaMediaVuelta_bloqueoLevantadoAlSalir_retornaNull() {
        Malla malla = new Malla(List.of(bloqueoHorizontal()));

        Nodo entrada = malla.entradaParaMediaVuelta(new Nodo(25, 10), new Nodo(25, 20), INICIO, bicicleta(),
                null, FIN + 1);

        assertEquals(null, entrada);
    }

    private static int longitud(List<Nodo> camino) {
        int total = 0;
        for (int i = 1; i < camino.size(); i++) {
            total += camino.get(i - 1).distanciaManhattan(camino.get(i));
        }
        return total;
    }

    /**
     * @return bloqueo de la columna x=30 entre y=0 e y=30, vigente entre INICIO y FIN
     */
    private static Bloqueo bloqueoParcial() {
        return new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(30, 0, 30, 30));
    }

    /**
     * @return bloqueo de la fila y=20 entre x=20 y x=30, vigente entre INICIO y FIN
     */
    private static Bloqueo bloqueoHorizontal() {
        return new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(20, 20, 30, 20));
    }

    /**
     * @return bicicleta (la unidad mas lenta) con un id cuyo refrigerio no cae en las pruebas
     */
    private static Vehiculo bicicleta() {
        Almacen central = new Almacen(0, new Nodo(27, 14), true, 0);
        return new Vehiculo(0, TipoVehiculo.BICICLETA, central);
    }

    /**
     * @param x columna que se bloquea por completo entre y=0 e y=50
     * @return bloqueo vigente entre INICIO y FIN
     */
    private Bloqueo bloqueoVertical(int x) {
        return new Bloqueo(INICIO, FIN, Malla.nodosDeTramo(x, 0, x, 50));
    }
}
