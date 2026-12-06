package pe.pucp.paqtracker.modulos.difusion.aplicacion.servicio;

import org.junit.jupiter.api.Test;
import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.ConfiguracionDominio;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Ruta;
import pe.pucp.paqtracker.modelo.TipoTramo;
import pe.pucp.paqtracker.modelo.TipoVehiculo;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.Coordenada;
import pe.pucp.paqtracker.simulacion.UnidadEnTransito;
import java.util.List;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pruebas de la interpolacion de posicion: camino en L, primero el eje x y luego el y.
 */
class ConstructorInstantaneaTest {

    private static final Tramo TRAMO = new Tramo(TipoTramo.VIAJE_A_ENTREGA, new Nodo(0, 0), new Nodo(10, 10),
            100, 120, 20, 1, 2);

    @Test
    void interpolar_cuartoDelTramo_avanzaSoloEnX() {
        assertEquals(new Coordenada(5, 0), ConstructorInstantanea.interpolar(TRAMO, 105));
    }

    @Test
    void interpolar_tresCuartosDelTramo_yaRecorrioXYAvanzaEnY() {
        assertEquals(new Coordenada(10, 5), ConstructorInstantanea.interpolar(TRAMO, 115));
    }

    @Test
    void interpolar_fueraDelTramo_quedaEnSusExtremos() {
        assertEquals(new Coordenada(0, 0), ConstructorInstantanea.interpolar(TRAMO, 90));
        assertEquals(new Coordenada(10, 10), ConstructorInstantanea.interpolar(TRAMO, 200));
    }

    @Test
    void rutaRestante_aMitadDelPrimerTramo_incluyeElRestoYElRetornoSinRepetirVertices() {
        Almacen central = ConfiguracionDominio.crearAlmacenes().get(0);
        List<Tramo> tramos = List.of(
                new Tramo(TipoTramo.VIAJE_A_ENTREGA, new Nodo(0, 0), new Nodo(10, 0), 0, 10, 10, 1, 2),
                new Tramo(TipoTramo.SERVICIO, new Nodo(10, 0), new Nodo(10, 0), 10, 70, 0, 1, 0),
                new Tramo(TipoTramo.RETORNO, new Nodo(10, 0), new Nodo(10, 10), 70, 80, 10, Tramo.SIN_PEDIDO, 0));
        Ruta ruta = new Ruta(new Vehiculo(0, TipoVehiculo.AUTO, central), central);
        ruta.setDestino(central);
        UnidadEnTransito unidad = new UnidadEnTransito(ruta.getVehiculo(), ruta, 0, 80, tramos);

        assertEquals(List.of(new Coordenada(5, 0), new Coordenada(10, 0), new Coordenada(10, 10)),
                ConstructorInstantanea.rutaRestante(unidad, 5));
        assertEquals(List.of(new Coordenada(10, 5), new Coordenada(10, 10)),
                ConstructorInstantanea.rutaRestante(unidad, 75));
    }

    @Test
    void recorridoTerminado_llegoAlAlmacenAntesDelPasoSa_seMuestraDisponible() {
        UnidadEnTransito unidad = transitoHasta(80);
        unidad.getVehiculo().setEstado(EstadoVehiculo.EN_RUTA);

        assertFalse(ConstructorInstantanea.recorridoTerminado(unidad.getVehiculo(), unidad, 79.5));
        assertTrue(ConstructorInstantanea.recorridoTerminado(unidad.getVehiculo(), unidad, 80));
        assertTrue(ConstructorInstantanea.recorridoTerminado(unidad.getVehiculo(), unidad, 95));
    }

    @Test
    void recorridoTerminado_averiadaOSinTransito_noCambiaSuEstado() {
        UnidadEnTransito unidad = transitoHasta(80);
        unidad.getVehiculo().setEstado(EstadoVehiculo.AVERIADA);

        assertFalse(ConstructorInstantanea.recorridoTerminado(unidad.getVehiculo(), unidad, 95));
        assertFalse(ConstructorInstantanea.recorridoTerminado(unidad.getVehiculo(), null, 95));
    }

    @Test
    void ubicacionFueraDeTramo_antesDeSalir_quedaEnSuPuntoDePartidaYNoEnElDestino() {
        UnidadEnTransito unidad = transitoDelCentralAlIntermedio(100, 160);

        assertEquals(new Coordenada(27, 14), ConstructorInstantanea.ubicacionFueraDeTramo(unidad, 99.5));
    }

    @Test
    void ubicacionFueraDeTramo_yaTermino_quedaEnSuAlmacenDeDestino() {
        UnidadEnTransito unidad = transitoDelCentralAlIntermedio(100, 160);

        assertEquals(RecorridoCamino.coordenada(unidad.getDestino().getUbicacion()),
                ConstructorInstantanea.ubicacionFueraDeTramo(unidad, 170));
    }

    private static UnidadEnTransito transitoDelCentralAlIntermedio(int salida, int libreEn) {
        List<Almacen> almacenes = ConfiguracionDominio.crearAlmacenes();
        Almacen central = almacenes.get(0);
        Almacen intermedio = almacenes.get(1);
        Ruta ruta = new Ruta(new Vehiculo(0, TipoVehiculo.AUTO, central), central);
        ruta.setDestino(intermedio);
        List<Tramo> tramos = List.of(new Tramo(TipoTramo.RETORNO, central.getUbicacion(),
                intermedio.getUbicacion(), salida, libreEn, 10, Tramo.SIN_PEDIDO, 0));
        return new UnidadEnTransito(ruta.getVehiculo(), ruta, salida, libreEn, tramos);
    }

    private static UnidadEnTransito transitoHasta(int libreEn) {
        Almacen central = ConfiguracionDominio.crearAlmacenes().get(0);
        Ruta ruta = new Ruta(new Vehiculo(0, TipoVehiculo.AUTO, central), central);
        ruta.setDestino(central);
        List<Tramo> tramos = List.of(new Tramo(TipoTramo.RETORNO, new Nodo(0, 0), new Nodo(10, 0), 0, libreEn, 10,
                Tramo.SIN_PEDIDO, 0));
        return new UnidadEnTransito(ruta.getVehiculo(), ruta, 0, libreEn, tramos);
    }
}
