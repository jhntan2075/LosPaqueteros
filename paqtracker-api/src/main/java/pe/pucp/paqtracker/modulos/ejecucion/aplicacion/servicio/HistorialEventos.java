package pe.pucp.paqtracker.modulos.ejecucion.aplicacion.servicio;

import pe.pucp.paqtracker.modulos.difusion.aplicacion.dto.MensajeEventoEjecucion;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Deque;
import java.util.List;

/**
 * Eventos ya difundidos de una ejecucion, para quien abre la corrida tarde: sin ellos la bitacora empezaba
 * vacia y faltaban bloqueos, averias y trasbordos anteriores (LE-075). Vive en memoria con la ejecucion,
 * como su ultima instantanea; se pierde si la API se reinicia. Lo escribe el hilo del motor y lo leen los
 * hilos HTTP, por eso sus metodos son sincronizados.
 */
public class HistorialEventos {

    /**
     * Eventos que se conservan. Cubre una corrida de varios dias aunque los pedidos registrados y
     * entregados sean la mayoria; los mas antiguos se descartan primero.
     */
    public static final int CAPACIDAD_POR_DEFECTO = 1000;

    private final int capacidad;
    private final Deque<MensajeEventoEjecucion> eventos = new ArrayDeque<>();

    /**
     * Crea un historial con la capacidad por defecto.
     */
    public HistorialEventos() {
        this(CAPACIDAD_POR_DEFECTO);
    }

    /**
     * @param capacidad eventos que se conservan; debe ser positiva
     * @throws IllegalArgumentException si la capacidad no es positiva
     */
    public HistorialEventos(int capacidad) {
        if (capacidad <= 0) {
            throw new IllegalArgumentException("La capacidad del historial debe ser positiva: " + capacidad);
        }
        this.capacidad = capacidad;
    }

    /**
     * Agrega un evento difundido; si se supera la capacidad, descarta el mas antiguo.
     *
     * @param evento evento difundido
     */
    public synchronized void agregar(MensajeEventoEjecucion evento) {
        eventos.addLast(evento);
        if (eventos.size() > capacidad) {
            eventos.removeFirst();
        }
    }

    /**
     * @return eventos conservados, el mas reciente primero por instante simulado; a igual instante, el
     *         ultimo difundido primero
     */
    public synchronized List<MensajeEventoEjecucion> recientes() {
        List<MensajeEventoEjecucion> copia = new ArrayList<>(eventos);
        Collections.reverse(copia);
        copia.sort(Comparator.comparingLong(MensajeEventoEjecucion::timestampSimuladoMs).reversed());
        return List.copyOf(copia);
    }
}
