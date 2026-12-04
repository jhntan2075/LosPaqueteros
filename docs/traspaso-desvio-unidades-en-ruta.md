# Traspaso: desvío de unidades en ruta (prueba OpeDiaDia)

Estado al 03-12-2026. Documento de trabajo para retomar en una sesión nueva; no es documentación oficial.

> **Actualización (03-12-2026, rama `feature/desvio-unidades-en-ruta`): el desvío está implementado.** Se eligió
> un `GestorDesvio` fuera del GA/IACO en vez de tocar `planificador.comun`. Está activo en todos los escenarios.
> Detalle, criterios y pendientes en CLAUDE.md §10.2. Las §2 y §3 de abajo quedan como contexto histórico.
>
> **Corrección a la §2:** en la reproducción del núcleo, la ronda 1 no se lleva toda la flota. Solo salen los
> 28 autos, porque el `Fragmentador` parte los pedidos de 90 en entregas de 24 que solo caben en autos. Quedan
> 116 motos y bicis libres. La causa real era otra: el criterio de riesgo evaluaba cada pedido urgente contra toda
> la flota libre, y las mismas 52 motos parecían cubrir los 16 pedidos (alcanzan para 5). Ahora la flota libre se
> reparte por hora límite.
>
> Resultado (`OrquestadorDesvioTest`): 28 autos se desvían a las 06:00 y cubren 8 pedidos urgentes. La ronda 2 pasa
> de 11 pedidos tarde a 0, y los pedidos de 36 h cedidos se reentregan a tiempo.

## 1. Qué pide la prueba

Prueba del escenario "Operaciones día a día" (indicación pre-publicada el 28-nov). Propósito: **comprobar la
replanificación**.

1. Insertar el bloqueo `01d01h10m-31d23h40m:23,17,28,17` (diciembre 2026). Tramo horizontal en y = 17, pegado al
   almacén central (27,14): corta las salidas hacia el norte.
2. Iniciar el día a día con la hora del servidor. Tabla de envíos limpia (sin data histórica ni proyectada).
3. **Ronda 1**: 4 estudiantes registran a mano, en simultáneo, 16 pedidos de 90 unidades, plazo 36 h, destinos al
   noreste (62–69, 47/49). Al menos 20 s entre registros.
4. Esperar a que la última unidad en salir haya recorrido al menos 4 km.
5. **Ronda 2**: 16 pedidos de 70 unidades, **plazo 4 h**, destinos al noroeste (1–8, 47/49), por archivo
   (conforme) o a mano (parcial).
6. Esperar 10–15 min: **las unidades deben cambiar de destino según prioridad y plazo.**

## 2. Por qué hoy no pasa

El planificador solo asigna pedidos a **unidades libres en un almacén**. Una unidad que salió sigue su ruta completa
hasta volver al almacén de destino.

- `Orquestador` (núcleo), Javadoc de la clase: "en cada paso el planificador corre solo sobre los pedidos que ya
  llegaron a la cola y las unidades libres".
- `Orquestador.construirEscenario` arma el escenario con la cola y las unidades libres.
- CLAUDE.md §5.4: "cada vehículo retoma desde su posición actual; la carga a bordo se mantiene salvo que una avería
  la libere".

Consecuencia: la ronda 1 son 1 440 unidades de producto; la flota por defecto lleva 1 344 por viaje
(28 autos × 24, 52 motos × 8, 64 bicis × 4). Sale casi completa al noreste. En la ronda 2 no hay unidades libres y
nadie se desvía.

## 3. Propuesta de diseño (a acordar con el equipo)

Idea: el producto P es el mismo para todos. Una unidad en ruta con carga para pedidos de 36 h puede desviarse a un
pedido de 4 h con esa misma carga; los de 36 h se reabastecen después.

En cada replanificación del día a día:

1. **Cortar** la ruta de cada unidad en ruta en su posición actual (`UnidadEnTransito.cortarEn`, ya usado por las
   averías). No cortar unidades en entrega, en refrigerio, averiadas ni fuera de turno.
2. **Devolver a la cola** sus entregas aún no hechas, conservando la **carga a bordo** como capacidad disponible en
   esa posición, **sin descontar stock** de ningún almacén (ver cómo `liberarCarga` reintegra stock en averías
   tipo 2/3, y evitar descontarlo dos veces).
3. **Planificar** con esas unidades como recursos: origen = nodo actual y carga inicial = lo que llevan. Requiere que
   los bloques compartidos (`planificador.comun`: `ConstructorSoluciones`, `Reparador`, `Fragmentador`,
   `InventarioProyectado`) acepten un origen arbitrario y una carga inicial. `EvaluadorFitness` no cambia.
4. **Evitar vaivenes**: aceptar el plan nuevo solo si mejora la aptitud, o solo cuando hay pedidos con holgura bajo
   el umbral (120 min). Si no, conservar la ruta anterior.
5. Reprogramar llegadas, km y métricas como en el trasbordo de averías tipo 1 (`reprogramarLlegadas`,
   `GestorTrasbordo`), que ya resuelve una parte de esto.

Decisiones abiertas:

- ¿Solo en el día a día o también en las simulaciones? Recomendado: parámetro por escenario, activo en el día a día.
  Las simulaciones y la comparación GA/IACO no deberían cambiar sin acordarlo.
- ¿Puede una unidad en ruta recargar en un almacén intermedio a mitad de camino?

Riesgos: es el núcleo del planificador y lo comparten GA e IACO (§5.1); afecta el visualizador (tramo cortado) y las
métricas. Estimación: 4–8 h con pruebas.

Prueba sugerida: reproducir las dos rondas en una prueba del núcleo y verificar que, tras la ronda 2, alguna unidad
que iba al noreste cambia de destino y que los pedidos de 4 h mejoran su llegada.

## 4. Otros pendientes del día a día

- **Hecho (rama `feature/dia-a-dia-bloqueos-y-archivos`):** el paso 1 se hace desde Incidencias › "+ Registrar
  bloqueo", a mano o con el archivo. El texto de abajo queda como contexto.
- **Insertar bloqueos desde la aplicación** (paso 1 de la prueba): hoy el día a día lee la carpeta
  `APP_DATOS_BLOQUEOS` solo al arrancar. Provisional: crear `bloqueo.2612.txt` en
  `/opt/paqtracker/datos-vacio/bloqueos/` y pulsar "Aplicar y reiniciar" en Configuración. Correcto (~1,5–2 h):
  registrar o subir bloqueos del día a día, guardarlos en la base y aplicarlos en caliente con replanificación.
- **Hecho (misma rama):** la ronda 2 se sube desde Pedidos › "Subir archivo". El texto de abajo queda como contexto.
- **Ronda 2 por archivo** (~1–1,5 h): endpoint que registre todas las líneas en el día a día con la hora del servidor
  y una sola replanificación; botón de carga en el módulo Pedidos. Hoy la subida de pedidos solo sirve para
  simulaciones.
- **Plan de mantenimiento del día a día**: sigue siendo el del sistema (sembrado al arrancar).
- **Ensayo**: medir cuánto tarda cada replanificación con un registro cada ~5 s.
- **Ya no aplica: el commit `fc923c1` (PR #72) revirtió el PR #69 y el refrigerio vuelve a ser en ruta.** Se
  conserva como contexto. Riesgo confirmado en la VM (03-12, 22:01): refrigerio en almacén (PR #69). Una unidad que no almorzó solo
  sale si vuelve antes del último inicio del refrigerio (fin del turno − 60 min: 06:00, 14:00, 22:00;
  `CalendarioTurnos.limiteRegreso`, `Reparador.repararRefrigerio`). Al acercarse ese límite, toda la flota libre
  sale a almorzar a la vez (`Orquestador.enviarARefrigerio`, "última oportunidad"). Resultado observado: pedido
  registrado a las 22:01 y toda la flota en refrigerio; sale recién al terminar el refrigerio y en la siguiente
  replanificación (Sa = 30 min reales en el día a día). Si la prueba cae ~1 h antes de esos límites, ningún vehículo
  se mueve por 1–1,5 h. Opciones: fijar la hora de la prueba fuera de esas ventanas; bajar
  `PLANIFICADOR_SA_MINUTOS`; escalonar el refrigerio o dejar salir a una unidad sin almorzar ante un pedido urgente
  (decisión de diseño de quien hizo el PR #69).

## 5. Estado de la VM y del repositorio

- `/etc/paqtracker/paqtracker.env` apunta a carpetas vacías: `APP_DATOS_BLOQUEOS=/opt/paqtracker/datos-vacio/bloqueos`,
  `APP_DATOS_MANTENIMIENTO=` vacío. `APP_DATOS_VENTAS` ya no se lee.
- Antes de la prueba: `bash paqtracker-infra/scripts/limpiar-dia-a-dia.sh` en la VM (respalda, pide `LIMPIAR`, borra
  pedidos e historial del día a día y reinicia la API). No probado aún contra el MySQL real.
- Respaldo de la base en la VM: `mysqldump --no-tablespaces --single-transaction -u paq_user -p paqtracker`. El root
  de MySQL pide clave; usar `paq_user` (clave en `DB_PASSWORD` del archivo de variables).
- CI: la descarga de Maven del wrapper a veces falla (el job cae en 0–1 s); se resuelve con "Re-run failed jobs".
  El token local no tiene permiso `workflow`: no se pueden subir cambios a `.github/workflows` desde la terminal.
- Compilación local: no hay JDK 21; sirve el JDK 25 de la extensión de VS Code
  (`~/.vscode/extensions/redhat.java-*/jre/25.*`) con `JAVA_HOME`.
