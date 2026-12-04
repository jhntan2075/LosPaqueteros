package pe.pucp.paqtracker.simulacion;

import pe.pucp.paqtracker.modelo.Almacen;
import pe.pucp.paqtracker.modelo.Entrega;
import pe.pucp.paqtracker.modelo.EscenarioOperativo;
import pe.pucp.paqtracker.modelo.EstadoVehiculo;
import pe.pucp.paqtracker.modelo.Nodo;
import pe.pucp.paqtracker.modelo.Pedido;
import pe.pucp.paqtracker.modelo.Ruta;
import pe.pucp.paqtracker.modelo.SolucionRuteo;
import pe.pucp.paqtracker.modelo.TipoTramo;
import pe.pucp.paqtracker.modelo.Tramo;
import pe.pucp.paqtracker.modelo.Vehiculo;
import pe.pucp.paqtracker.planificador.comun.EvaluadorFitness;
import pe.pucp.paqtracker.planificador.comun.InventarioProyectado;
import pe.pucp.paqtracker.planificador.comun.Reparador;
import pe.pucp.paqtracker.util.CalculadoraTiempos;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Decide que unidades en ruta se desvian para atender un pedido de la cola que las unidades libres ya no
 * entregan a tiempo (prueba OpeDiaDia del curso, 28-11-2026: "las unidades deben cambiar de destino segun
 * prioridad y plazo").
 *
 * El producto P es el mismo para todos los pedidos: una unidad en ruta puede entregar al pedido urgente con
 * la carga que lleva para otros pedidos. Para hacerle espacio cede las entregas a bordo de plazo holgado, que
 * vuelven a planificarse y salen despues con producto nuevo de un almacen. Solo se cede una entrega si su hora
 * limite supera a la del pedido urgente en al menos el umbral de holgura y si, saliendo de nuevo desde el
 * almacen mas cercano en el siguiente ciclo, le sobra ese mismo umbral: el desvio no debe crear otro pedido
 * en riesgo. Las entregas que se quedan y llegaban a tiempo deben seguir llegando a tiempo.
 *
 * Un pedido se cubre entero o no se desvia ninguna unidad: desviar unidades para una parte, si el resto
 * llegara tarde de todos modos, solo desordena la flota. Corre fuera de la metaheuristica, como el despacho
 * directo y el trasbordo por averia, para no alterar los bloques compartidos con que se comparan el GA y el
 * IACO (CLAUDE.md §5.1).
 */
final class GestorDesvio {

    /** Unidades que se evaluan con el trazado exacto, entre las preseleccionadas con distancia Manhattan. */
    static final int MAXIMO_CANDIDATAS = 5;

    /** Identificador de la entrega que una unidad toma al desviarse; el mismo que usa el despacho directo. */
    private static final int ID_TOMADA = 0;

    private final EscenarioOperativo escenario;
    private final int instante;
    private final int saMinutos;
    private final int umbralHolgura;
    private final Reparador reparador;
    private final Map<Integer, Integer> stock;
    private final Map<UnidadEnTransito, Estado> estados = new IdentityHashMap<>();

    /**
     * Desvio decidido para una unidad.
     *
     * @param anterior recorrido que la unidad ejecutaba
     * @param nuevo    recorrido con el desvio: lo ya hecho y, desde el punto, las entregas nuevas
     * @param tomada   porcion del pedido urgente que la unidad entrega con su carga a bordo
     * @param cedidas  entregas a bordo que la unidad deja de llevar y vuelven a planificarse
     * @param inicio   instante desde el que la unidad cambia de recorrido
     */
    record Plan(UnidadEnTransito anterior, UnidadEnTransito nuevo, Entrega tomada, List<Entrega> cedidas,
                int inicio) {
    }

    /**
     * @param escenario escenario con la malla vigente y los almacenes, en el instante del desvio
     * @param saMinutos salto del reloj, para estimar cuando puede volver a salir una entrega cedida
     */
    GestorDesvio(EscenarioOperativo escenario, int saMinutos) {
        this.escenario = escenario;
        this.instante = escenario.getInstanteActual();
        this.saMinutos = saMinutos;
        this.umbralHolgura = EvaluadorFitness.UMBRAL_HOLGURA_MINUTOS;
        this.reparador = new Reparador(escenario);
        this.stock = InventarioProyectado.calcular(new SolucionRuteo(), escenario);
    }

    /**
     * Busca unidades en ruta que, entre todas, entreguen a tiempo la cantidad completa del pedido. Elige una
     * por una la que mas carga aporta y, a igualdad, la que llega antes.
     *
     * @param pedido   pedido de la cola a cubrir
     * @param enRuta   unidades en transito; no se modifica
     * @param ocupadas unidades que no pueden desviarse (ya se desviaron en este paso)
     * @return un plan por unidad desviada, o lista vacia si no se puede cubrir el pedido a tiempo
     */
    List<Plan> cubrir(Pedido pedido, List<UnidadEnTransito> enRuta, Set<Vehiculo> ocupadas) {
        Set<Vehiculo> usadas = Collections.newSetFromMap(new IdentityHashMap<>());
        usadas.addAll(ocupadas);
        List<Plan> planes = new ArrayList<>();
        int restante = pedido.getCantidad();
        while (restante > 0) {
            Plan mejor = mejorPlan(pedido, restante, enRuta, usadas);
            if (mejor == null) {
                return List.of();
            }
            planes.add(mejor);
            usadas.add(mejor.nuevo().getVehiculo());
            restante -= mejor.tomada().getCantidad();
        }
        return planes;
    }

    private Plan mejorPlan(Pedido pedido, int restante, List<UnidadEnTransito> enRuta, Set<Vehiculo> usadas) {
        Plan mejor = null;
        for (Candidata candidata : preseleccionar(pedido, restante, enRuta, usadas)) {
            Plan plan = candidata.planPara(pedido);
            if (plan != null && (mejor == null || supera(plan, mejor, pedido))) {
                mejor = plan;
            }
        }
        return mejor;
    }

    private static boolean supera(Plan plan, Plan mejor, Pedido pedido) {
        int cantidad = plan.tomada().getCantidad();
        if (cantidad != mejor.tomada().getCantidad()) {
            return cantidad > mejor.tomada().getCantidad();
        }
        return llegadaDe(plan, pedido) < llegadaDe(mejor, pedido);
    }

    private static int llegadaDe(Plan plan, Pedido pedido) {
        return plan.nuevo().llegadasPorEntrega().get(plan.tomada());
    }

    /**
     * Filtro barato con distancia Manhattan: unidades con carga que pueden ceder y que llegarian a tiempo en
     * linea recta. Se queda con las {@link #MAXIMO_CANDIDATAS} que mas aportan y, a igualdad, llegan antes.
     */
    private List<Candidata> preseleccionar(Pedido pedido, int restante, List<UnidadEnTransito> enRuta,
                                           Set<Vehiculo> usadas) {
        List<Candidata> candidatas = new ArrayList<>();
        for (UnidadEnTransito unidad : enRuta) {
            if (usadas.contains(unidad.getVehiculo()) || !puedeDesviarse(unidad)) {
                continue;
            }
            Estado estado = estados.computeIfAbsent(unidad, Estado::new);
            Candidata candidata = estado.candidataPara(pedido, restante);
            if (candidata != null && candidata.llegadaEstimada <= pedido.getHoraLimite()) {
                candidatas.add(candidata);
            }
        }
        candidatas.sort(Comparator.comparingInt((Candidata candidata) -> -candidata.cupo)
                .thenComparingInt(candidata -> candidata.llegadaEstimada)
                .thenComparingInt(candidata -> candidata.estado.transito.getVehiculo().getId()));
        return candidatas.size() > MAXIMO_CANDIDATAS ? candidatas.subList(0, MAXIMO_CANDIDATAS) : candidatas;
    }

    /**
     * Solo se desvia una unidad que ya salio en un paso anterior (la que salio en este paso ya responde al
     * plan vigente), que sigue en ruta y que no va a un trasvase por averia.
     */
    private boolean puedeDesviarse(UnidadEnTransito unidad) {
        if (unidad.getVehiculo().getEstado() != EstadoVehiculo.EN_RUTA || unidad.getSalida() >= instante) {
            return false;
        }
        int inicio = inicioDesvio(unidad);
        return unidad.getLibreEn() > inicio && unidad.getTramos().stream().noneMatch(tramo ->
                tramo.getLlegada() > inicio && (tramo.getTipo() == TipoTramo.VIAJE_A_TRASBORDO
                        || tramo.getTipo() == TipoTramo.TRASVASE));
    }

    /** Una unidad que esta acondicionando una entrega la termina antes de desviarse. */
    private int inicioDesvio(UnidadEnTransito unidad) {
        Optional<Tramo> enCurso = unidad.tramoEnCurso(instante);
        return enCurso.filter(tramo -> tramo.getTipo() == TipoTramo.SERVICIO).map(Tramo::getLlegada)
                .orElse(instante);
    }

    /**
     * Una entrega a bordo se cede solo si es de menor prioridad que el pedido urgente por un margen claro y si
     * aun le sobra holgura al volver a salir desde el almacen mas cercano en el siguiente ciclo.
     */
    private boolean esCedible(Entrega entrega, Pedido pedido, Vehiculo vehiculo) {
        if (entrega.getHoraLimite() - pedido.getHoraLimite() < umbralHolgura) {
            return false;
        }
        int viaje = CalculadoraTiempos.minutosDeViaje(distanciaDesdeAlmacen(entrega.getDestino()), vehiculo);
        return entrega.getHoraLimite() - (instante + saMinutos + viaje) >= umbralHolgura;
    }

    private int distanciaDesdeAlmacen(Nodo destino) {
        return escenario.getAlmacenes().stream()
                .mapToInt(almacen -> almacen.getUbicacion().distanciaManhattan(destino)).min().orElse(0);
    }

    private static Set<Entrega> identidad(List<Entrega> entregas) {
        Set<Entrega> conjunto = Collections.newSetFromMap(new IdentityHashMap<>());
        conjunto.addAll(entregas);
        return conjunto;
    }

    /** Lo que una unidad en ruta lleva y donde esta al desviarse; se calcula una vez por paso. */
    private final class Estado {

        private final UnidadEnTransito transito;
        private final int inicio;
        private final Nodo posicion;
        private final List<Entrega> pendientes;
        private final Map<Entrega, Integer> llegadasPrevias = new IdentityHashMap<>();
        private final int carga;

        Estado(UnidadEnTransito transito) {
            this.transito = transito;
            this.inicio = inicioDesvio(transito);
            this.posicion = transito.ubicacionEn(inicio);
            UnidadEnTransito.Corte corte = transito.cortarEn(inicio);
            this.pendientes = corte.entregasPendientes();
            for (int i = 0; i < pendientes.size(); i++) {
                llegadasPrevias.put(pendientes.get(i), corte.tramosPendientes().get(i).getLlegada());
            }
            this.carga = pendientes.stream().mapToInt(Entrega::getCantidad).sum();
        }

        /**
         * Reparte la carga a bordo entre el pedido urgente y lo que se queda: las entregas no cedibles se
         * quedan siempre; de las cedibles, las de hora limite mas cercana mientras quepan.
         *
         * @return candidata con su cupo para el pedido, o null si no puede aportar nada
         */
        Candidata candidataPara(Pedido pedido, int restante) {
            Vehiculo vehiculo = transito.getVehiculo();
            List<Entrega> cedibles = new ArrayList<>();
            int cargaFija = 0;
            for (Entrega entrega : pendientes) {
                if (esCedible(entrega, pedido, vehiculo)) {
                    cedibles.add(entrega);
                } else {
                    cargaFija += entrega.getCantidad();
                }
            }
            int cupo = Math.min(restante, carga - cargaFija);
            if (cupo <= 0) {
                return null;
            }
            cedibles.sort(Comparator.comparingInt(Entrega::getHoraLimite));
            Set<Entrega> quedan = Collections.newSetFromMap(new IdentityHashMap<>());
            int libre = carga - cargaFija - cupo;
            for (Entrega entrega : cedibles) {
                if (entrega.getCantidad() <= libre) {
                    quedan.add(entrega);
                    libre -= entrega.getCantidad();
                }
            }
            Set<Entrega> cedidas = identidad(cedibles);
            cedidas.removeAll(quedan);
            List<Entrega> conservadas = pendientes.stream().filter(entrega -> !cedidas.contains(entrega)).toList();
            List<Entrega> cedidasEnOrden = pendientes.stream().filter(cedidas::contains).toList();
            int viaje = CalculadoraTiempos.minutosDeViaje(posicion.distanciaManhattan(pedido.getDestino()), vehiculo);
            return new Candidata(this, cupo, conservadas, cedidasEnOrden, inicio + viaje);
        }
    }

    /** Una unidad con el reparto de su carga para un pedido concreto. */
    private final class Candidata {

        private final Estado estado;
        private final int cupo;
        private final List<Entrega> conservadas;
        private final List<Entrega> cedidas;
        private final int llegadaEstimada;

        Candidata(Estado estado, int cupo, List<Entrega> conservadas, List<Entrega> cedidas, int llegadaEstimada) {
            this.estado = estado;
            this.cupo = cupo;
            this.conservadas = conservadas;
            this.cedidas = cedidas;
            this.llegadaEstimada = llegadaEstimada;
        }

        /**
         * Inserta la porcion del pedido en la primera posicion de la secuencia que la entrega a tiempo sin dejar
         * tarde ninguna entrega que se queda y llegaba a tiempo; la primera es la que llega antes.
         *
         * @return plan del desvio, o null si ninguna posicion cumple
         */
        Plan planPara(Pedido pedido) {
            Entrega tomada = new Entrega(ID_TOMADA, pedido.getId(), pedido.getDestino(), cupo,
                    pedido.getInstanteRegistro(), pedido.getPlazo());
            for (int posicion = 0; posicion <= conservadas.size(); posicion++) {
                List<Entrega> secuencia = new ArrayList<>(conservadas);
                secuencia.add(posicion, tomada);
                UnidadEnTransito nuevo = trazar(secuencia);
                if (cumplePlazos(nuevo, tomada)) {
                    return new Plan(estado.transito, nuevo, tomada, cedidas, estado.inicio);
                }
            }
            return null;
        }

        /** Lo ya recorrido hasta el punto y, desde ahi, la secuencia nueva y la vuelta al almacen mas cercano. */
        private UnidadEnTransito trazar(List<Entrega> secuencia) {
            UnidadEnTransito transito = estado.transito;
            Vehiculo vehiculo = transito.getVehiculo();
            Nodo ultimo = secuencia.get(secuencia.size() - 1).getDestino();
            Almacen destino = reparador.almacenValido(ultimo, stock, vehiculo.getCapacidad());
            List<Tramo> tramos = transito.tramosHasta(estado.inicio);
            tramos.addAll(CalculadoraTiempos.trazarDesde(escenario, vehiculo, estado.posicion, secuencia,
                    destino.getUbicacion(), estado.inicio));
            Set<Entrega> pendientes = identidad(estado.pendientes);
            Ruta ruta = new Ruta(vehiculo, transito.getOrigen());
            transito.getRuta().getSecuencia().stream().filter(hecha -> !pendientes.contains(hecha))
                    .forEach(ruta.getSecuencia()::add);
            ruta.getSecuencia().addAll(secuencia);
            ruta.setDestino(destino);
            return new UnidadEnTransito(vehiculo, ruta, transito.getSalida(),
                    tramos.get(tramos.size() - 1).getLlegada(), tramos);
        }

        private boolean cumplePlazos(UnidadEnTransito nuevo, Entrega tomada) {
            Map<Entrega, Integer> llegadas = nuevo.llegadasPorEntrega();
            if (llegadas.get(tomada) > tomada.getHoraLimite()) {
                return false;
            }
            for (Entrega entrega : conservadas) {
                boolean ibaATiempo = estado.llegadasPrevias.get(entrega) <= entrega.getHoraLimite();
                if (ibaATiempo && llegadas.get(entrega) > entrega.getHoraLimite()) {
                    return false;
                }
            }
            return true;
        }
    }
}
