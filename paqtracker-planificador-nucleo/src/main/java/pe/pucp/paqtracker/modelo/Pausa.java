package pe.pucp.paqtracker.modelo;

/**
 * Intervalo en que una unidad esta detenida dentro de un tramo, por ejemplo su refrigerio (LE-024).
 *
 * @param inicio minuto absoluto en que se detiene
 * @param fin    minuto absoluto en que retoma la marcha
 */
public record Pausa(int inicio, int fin) {

    /**
     * @throws IllegalArgumentException si el fin es anterior al inicio
     */
    public Pausa {
        if (fin < inicio) {
            throw new IllegalArgumentException("La pausa termina en " + fin + ", antes de empezar en " + inicio);
        }
    }

    /**
     * @return minutos que dura la pausa
     */
    public int duracion() {
        return fin - inicio;
    }

    /**
     * Minutos de la pausa que ya transcurrieron en un instante.
     *
     * @param instante minuto absoluto, puede ser fraccionario
     * @return minutos detenida hasta ese instante, entre cero y la duracion
     */
    public double transcurridaEn(double instante) {
        return Math.max(0.0, Math.min(instante, fin) - inicio);
    }

    /**
     * @param desplazamiento minutos a desplazar
     * @return la misma pausa, desplazada en el tiempo
     */
    public Pausa desplazar(int desplazamiento) {
        return new Pausa(inicio + desplazamiento, fin + desplazamiento);
    }
}
