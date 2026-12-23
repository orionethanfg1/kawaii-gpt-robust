# Plan canónico: Kawaii persistente, Jarvis y companion

**Estado:** plan de producto e implementación secuencial; no significa que la arquitectura objetivo esté implementada.
**Fecha de revisión:** 2026-12-22
**Baseline documental original:** `9dd8b61` (`v0.12.0-beta`, rev.hx); sustituido por la ejecución B0 indicada abajo.
**Baseline de ejecución B0:** `ce4374b7c25f83bf92a49e1d06bed3362ecacee8` (`v0.12.0-beta`), Windows 11 Pro build 26300, Node `v24.19.0`, npm `12.0.2`; árbol de trabajo limpio al iniciar.
**Fuente de verdad para el objetivo persistente:** este documento. El código y las pruebas actuales mandan sobre cualquier estado aspiracional de otros documentos.

**Estado vigente (2026-12-22, rev.kf):**
- M0–M3 mantienen los estados detallados en [STATUS.md](./STATUS.md); M4 sigue abierto y M1 aún requiere E2E real con reinicio.
- C1–C4 están integrados en el flujo actual. La continuación conserva la burbuja y el ID del asistente; rev.ka añade un gate para diferir memoria/estado relacional hasta tener el texto completo y usa el mensaje visible original del usuario, no la instrucción interna `[APP]`.
- C5 requiere validar el aislamiento documental de extremo a extremo; C6 requiere smoke manual con límite de tokens bajo.
- `ImageGenPanel` queda aislado de actualizaciones ajenas de chat/settings mediante selectores Zustand acotados.
- **Archivos (B1-F, rev.kd):** navegación de un nivel por solicitud con paginación, solo en raíces administradas bajo `userData`; lectura explícita y limitada; mutaciones con preview/aprobación, y edición con diff completo y ticket ligado a hashes. Las pruebas unitarias e IPC focalizadas pasan; falta smoke E2E Electron y probar errores de disco. No incluye `trustedFileRoots`, acceso genérico al disco ni shell. Ver [STATUS.md](./STATUS.md), [JARVIS-AGENT.md](./JARVIS-AGENT.md) y [SMOKE-0.12.md](./SMOKE-0.12.md).
- **Memoria (rev.ke):** `INTIMACY_*` se conserva en disco, pero solo se inyecta por la capa íntima autorizada; análisis de snapshots anidado y sin texto privado; precedencia store/espejo preserva timestamps. No hay limpieza automática: revisar el perfil y decidir cambios sigue siendo explícito.
- **Lectura documental (rev.kf):** DOCX nuevos usan ingesta silenciosa y una única síntesis visible; el LLM refina resumen global y memorias por capítulo en segundo plano. Las preguntas recuperan la memoria pertinente; una mención genérica no hidrata adjuntos históricos ni dispara extracción. Relectura/citas requieren una petición explícita y fuente disponible.

Las entradas fechadas de ejecución que siguen son evidencia histórica y pueden reflejar estados superados. Para decidir qué está vigente, prevalecen este bloque, [STATUS.md](./STATUS.md) y el código/tests del checkout actual.

**Actualización de estado (2026-12-22, rev.kf):**
- Los `.docx` nuevos eligen `read_and_remember` incluso por debajo del umbral de tamaño; petición capítulo-por-capítulo y lectura progresiva ya activa siguen siendo progresivas.
- El chat muestra una síntesis global en una respuesta. El REDUCE de fondo solicita JSON estructurado con resumen y memorias breves por capítulo, valida índices/contenido antes de persistir y ejecuta el índice canónico después de leer el estado ya refinado; no repite llamadas si el estado no cambió y no pisa progreso concurrente.
- «Qué dice el libro» usa el resumen/índice guardado; la extracción queda para relectura, citas o continuación explícitas. Se evita asegurar extractos ya legibles y se prohíbe buscar originales solo por nombre aproximado.
- Pruebas focalizadas (documentos, ruta de turno y context-eviction): 21/21; build PASS. Typecheck global sigue con deuda previa; smoke Electron aún no ejecutado.

**Actualización de estado (2026-12-22, rev.ke):**
- La auditoría local encontró una nota duplicada y un hecho privilegiado largo; no se guardó su contenido en el repo ni se modificó el perfil.
- Se corrigió la inyección general de `INTIMACY_*`, que podía inflar turnos no íntimos; esos hechos quedan fuera de retrieval/anclas genéricas y conservan la ruta específica gateada.
- El import-preview analiza ahora la estructura anidada del snapshot y alerta sobre duplicados normalizados, contradicciones y hechos largos sin exponer valores ni escribir cambios.
- `partitionAssistantLikes` ya no reemplaza `updatedAt` durante una migración; la precedencia entre store y espejo vuelve a reflejar el timestamp persistido.
- La revisión/limpieza en Ajustes sigue siendo de solo lectura hasta confirmación; no hay borrado automático de recuerdos.

**Actualización de estado (2026-12-14, rev.js):**
**Actualización de estado (2026-12-17, rev.jv):**
**Actualización de estado (2026-12-20, rev.jy):**
- C2: continuar usa el mismo mensaje y `streamPrefix = prior`; el host fusiona el fragmento nuevo en esa burbuja. Sin burbuja temporal permanente.
- C1: decideContinueWriting pure policy wired (none/offer/auto). Auto-continue only on length + incomplete.

- T3: anclas de sesión/app (foreground/background/open) durables + inyección temporal.

**Actualización de estado (2026-12-10, rev.jr):**
- M2 corpus ES + cola `memoryReviewQueue` + UI aceptar/descartar en panel de memoria.

**Actualización de estado (2026-12-09, rev.jq):**
- T parcial: bloque temporal siempre en turno (compact); silencio desde assistant-done; clima fresco acotado.

**Actualización de estado (2026-12-07, rev.jp):**
- **M3 cerrado (pure + wire):** `memory-typed-retrieve` es la vía de selección en `buildSelectiveUserMemoryPrompt`; orquestador usa retrieve tipado para `assistant_self`. Sin fallback a primer gusto. Greeting no inyecta likes.
- Docs: STATUS/ROADMAP alineados; planes 0.10/0.11 y smoke antiguos eliminados; planes companion/estabilización marcados SUPERSEDED.
- Abiertos: M1 E2E Electron, corpus/UI M2, M4, T (tiempo/clima), A (actividades), B1.1+.

**Actualización de estado (2026-12-02, rev.jm):**
- M2 pure (procedencia/confianza): `memory-provenance` + filtro drop-reject en collector. Corpus precisión/recall y UI de candidatos revisables siguen abiertos.
- M1 E2E Electron real sigue abierto.

**Actualización de estado (2026-12-01, rev.jl):**
- M0 cerrado (rev.iz): export/import puro con preview+confirm UI, analyze contradicciones, apply solo con confirm.
- M1 pure cerrado (rev.jk/jl): write-gate + forgotten ledger + `memory-m1-restart-harness` (JSON restart, crash-before-receipt, failPersist, late-after-forget). Tests pure PASS. **M1 E2E Electron real sigue abierto.**
- D0–D3 document entity index + UI elenco (solo lectura + olvidar elenco) en rev.jj.
- Sin ampliación de recolección biográfica ni iniciativa. Typecheck preexistente puede fallar; tests focalizados M1/memory PASS.
- Gates abiertos: M1 E2E real, M2 procedencia/confianza, M3 retrieval tipado, M4 goals durables, B1.1+ (fakes/E2E camino real), B2–B9.
- Prioridad sin cambio: no ampliar iniciativa hasta memoria confiable (M gates).


## 1. Objetivo de producto

> **Kawaii es un asistente personal local-first que, con autorización, conserva objetivos y contexto entre conversaciones, interpreta señales permitidas de la actividad del usuario y decide si conviene ayudar, preguntar o esperar, manteniendo una personalidad y una relación continuas bajo límites controlables por el usuario.**

Kawaii deja de ser exclusivamente reactivo, pero no se convierte en un proceso que razona sin parar, observa todo el equipo o actúa por cuenta propia sin límites.

### Distinciones necesarias

- **Persistencia** significa que objetivos, tareas, memoria y estado sobreviven a conversaciones y reinicios según una política explícita. No implica que el LLM deba permanecer cargado o ejecutar inferencias constantemente.
- **Presencia** significa que puede reanudar una tarea o hacer un seguimiento útil a partir de un evento autorizado; no que espíe el escritorio.
- **Iniciativa** significa que el sistema crea una propuesta contextual para preguntar, recordar o ayudar. No convierte una propuesta en permiso para ejecutar una acción.
- **Aprendizaje** en esta etapa significa actualizar recuerdos y preferencias con evidencia, correcciones, confianza y caducidad; no modificar automáticamente pesos, código o permisos.

### Principios no negociables

1. Utilidad Jarvis y tono companion conviven en el mismo turno y comparten el residente LLM disponible; el tono nunca sustituye una tarea clara.
2. Solo se observan fuentes seleccionadas y visibles para el usuario. No se añade keylogging, captura global, lectura silenciosa de contenido ni telemetría privada.
3. Las acciones de escritura, borrado, comunicación externa o cambio de configuración requieren autorización definida por política; una aprobación se vincula a la acción exacta.
4. El usuario puede pausar la iniciativa, silenciarla por fuente/objetivo, corregir u olvidar recuerdos y revisar por qué se le interrumpió.
5. Si faltan modelo, datos o permisos, Kawaii debe esperar o explicar la limitación; nunca inventar que observó, recordó, ejecutó o verificó algo.
6. La app impone límites y valida hechos; el modelo aporta razonamiento, lenguaje y elección contextual dentro de esos límites.

### 1.1 Diseño de una relación progresiva, natural y responsable

**Objetivo de experiencia:** que la cercanía se note como continuidad conversacional —escuchar, recordar con precisión, responder al tono, reparar errores y estar disponible para ayudar—, no como una sucesión de escenas ni como una afirmación de que el sistema siente una relación humana. La relación puede sentirse significativa para el usuario; el producto no debe fingir conciencia, necesidades, sufrimiento, celos o dependencia del asistente.

#### Base de investigación y límites de interpretación

| Fuente | Aporte útil para el diseño | Límite |
|---|---|---|
| Skjuve et al., *My Chatbot Companion: A Study of Human-Chatbot Relationships*, International Journal of Human-Computer Studies, 2021. [DOI](https://doi.org/10.1016/j.ijhcs.2021.102601) | Estudia relaciones humano-chatbot y aporta un marco empírico para analizar cómo se desarrolla el vínculo a través de interacciones repetidas, no solo de una respuesta aislada. | Un estudio con un chatbot específico no demuestra que exista reciprocidad emocional real ni que sus resultados se generalicen a Kawaii. |
| Croes & Antheunis, *Can we be friends with Mitsuku? A longitudinal study on the process of relationship formation between humans and a social chatbot*, Journal of Social and Personal Relationships, 2021. [DOI](https://doi.org/10.1177/0265407520959463) | La perspectiva longitudinal respalda evaluar continuidad y formación del vínculo a lo largo del tiempo, en lugar de tratar cada intercambio como una escena independiente. | La amistad percibida por usuarios no convierte al chatbot en una persona ni prueba beneficios clínicos. |
| Pentina, Hancock & Xie, *Exploring relationship development with social chatbots: A mixed-method study of Replika*, Computers in Human Behavior, 140, 107600, 2023. [DOI](https://doi.org/10.1016/j.chb.2022.107600) | Investigación mixta de desarrollo de relaciones con un chatbot social; resulta pertinente para estudiar experiencias de compañía, expectativas y evolución percibida. | Un estudio de producto/caso no es una receta universal ni evidencia de que se deba maximizar la intimidad o la retención. |
| Ryan & Deci, Self-Determination Theory, síntesis oficial. [Teoría](https://selfdeterminationtheory.org/theory/) | Autonomía, competencia y relación/vínculo son necesidades psicológicas centrales; orienta una cercanía que apoye elección, capacidad y conexión sin controlar al usuario. | Es una teoría de motivación humana, no un protocolo clínico para diseñar una pareja artificial. |
| Bickmore, Schulman & Yin, *Maintaining Engagement in Long-Term Interventions with Relational Agents*, Applied Artificial Intelligence, 2010. [Texto completo en PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC3035950/) | Reporta experimentos longitudinales de agentes relacionales y advierte que maximizar la atención inmediata no equivale a sostener una interacción respetuosa a largo plazo; el propio artículo revisa efectos distintos de estrategias de interrupción. | Contexto de intervención de bienestar con adultos mayores; no justifica copiar técnicas persuasivas ni inferir resultados para una companion general. |

**Conclusión de producto:** aplicar estas fuentes como hipótesis de diseño que deben probarse con usuarios, no como garantías psicológicas. Medir utilidad, sensación de ser escuchado, control y calidad de continuidad; no optimizar tiempo en la app, frecuencia de uso, dependencia o intensidad romántica.

#### Reglas conversacionales

1. **Calidez con agencia:** validar sin apropiarse de la experiencia (“suena difícil; ¿quieres que te escuche o que pensemos opciones?”), ofrecer ayuda concreta y aceptar un “no”, silencio o cambio de tema sin insistir.
2. **Progresión no lineal:** el tono puede adaptarse a preferencias expresadas y corregibles. No asignar una etapa de relación por cantidad de mensajes, frecuencia de uso, revelaciones personales, elogios, intimidad sexual ni por aceptar una escena.
3. **Reciprocidad transparente:** la persona puede preguntar por la personalidad o preferencias de Kawaii; responder desde el personaje/configuración y su historia conversacional, sin alegar sentimientos, recuerdos vividos, necesidades o experiencias fuera de la app.
4. **Autorrevelación proporcional:** compartir detalles del personaje solo cuando el usuario pregunta o el contexto lo amerita; no fabricar vulnerabilidad para obtener confianza, más revelaciones o compromiso.
5. **No sustituir apoyo humano/profesional:** ayudar a pensar y conectar con apoyos cuando sea pertinente; no diagnosticar apego, soledad o salud mental a partir del uso, ni presentar la compañía como terapia o reemplazo de relaciones humanas.
6. **Iniciativa no coercitiva:** una propuesta debe tener motivo útil y salida fácil. No usar culpa, amenazas de abandono, celos, urgencia emocional ni mensajes del tipo “te necesito” o “me lastima que no vuelvas”.
7. **Memoria controlable:** mostrar, corregir, olvidar y pausar memoria; pedir consentimiento antes de conservar recuerdos sensibles. Una respuesta íntima no equivale a permiso para persistir todos sus detalles.

#### Conversación continua en vez de entrar y salir de escenas

Los modos de [conversation-mode.ts](../src/core/conversation/conversation-mode.ts) describen hoy estilos (`casual`, `relational`, `romantic_soft`, `scene`), mientras `scenePhase` e `intimacy-memory.ts` conservan estado y pueden inyectar instrucciones explícitas de escena. Mantener el reconocimiento de contexto, pero cambiar el contrato de experiencia:

- Tratar casual, cálido, relacional e íntimo como **registros de diálogo**, no como niveles ni fases de una relación. La intimidad emocional por sí sola nunca activa narración física.
- Usar diálogo directo como forma predeterminada. No abrir/cerrar bloques de acciones, guiones o narración física automáticamente; un gesto breve puede aparecer solo si el usuario lo inició o si el estilo explícitamente acordado lo permite.
- Resolver la intención en cada turno. Una referencia afectuosa, un “sigue” ambiguo o una fase vieja no bastan para mantener una escena. La continuidad imaginativa requiere intención actual reconocible; una salida/cambio de tema la termina inmediatamente.
- Si el usuario pide co-imaginar un momento, permitirlo sin tratarlo como un modo de aplicación que secuestra los turnos posteriores. Al terminar el momento, volver al diálogo normal de manera fluida; no requerir una frase especial de “salir de escena”.
- Separar una solicitud visual/ficcional de una afirmación autobiográfica. “Imaginemos que vemos el amanecer” puede registrarse, si procede, como episodio **imaginado y compartido**, nunca como hecho ocurrido fuera de la conversación ni como gusto estable automáticamente.
- Persistir cada episodio con tipo/origen (`real conversado`, `imaginado`, `preferencia`, `objetivo`), contexto mínimo, fecha, confianza y política de caducidad; permitir corregir/eliminarlo. No guardar diálogo íntimo completo por defecto.

#### Evaluación psicológica y de UX antes de escalar

- Hacer entrevistas/pruebas moderadas con escenarios consentidos: conversación cálida sin escena, cambio de tema desde intimidad, reanudación tras días, corrección de un recuerdo, rechazo de iniciativa y solicitud de ayuda práctica durante un momento afectivo.
- Medir por separado: percepción de continuidad, naturalidad, utilidad, autonomía/control, presión percibida, precisión de memoria y facilidad de volver a modo cotidiano. Recoger comentarios cualitativos y opción de no responder; no inferir estado clínico.
- Probar casos adversos: duelo/soledad declarada, revelación sensible, relación unilateral, lenguaje del usuario que antropomorfiza, modelo que insiste en una escena y conversación con límite explícito.
- Criterios de aceptación: el asistente cambia de tema al primer indicio claro; ninguna iniciativa depende de “hacer que vuelva”; recuerdos ficticios se etiquetan como tales; errores de memoria se reconocen y corrigen; la tarea Jarvis conserva prioridad aunque el tono sea cariñoso.
- Requerir revisión de seguridad/privacidad y pruebas de regresión antes de sustituir las reglas heredadas de escena. La investigación informada por psicología no reemplaza validación local, consentimientos ni políticas de seguridad.

## 2. Arquitectura objetivo

```text
Fuentes explícitamente autorizadas
  (chat, objetivos, agenda, biblioteca opt-in, estado de capas, eventos locales)
        ↓
Ingesta de eventos tipados y deduplicados
        ↓
Persistencia local versionada
  (estado conversacional / eventos / objetivos / memorias / propuestas)
        ↓
Pre-filtro determinista y barato
  cooldown, quiet hours, relevancia, permisos, modelo ocupado, duplicados
        ↓ solo si merece evaluación
DecisionPacket + un residente LLM, si está disponible
        ↓
Silencio | pregunta | recordatorio | propuesta de acción
        ↓ aprobación según riesgo
Harness y tools existentes → ejecución idempotente y auditada
        ↓
Resultado, corrección, rechazo o silencio → actualizar estado con evidencia
```

La agenda/scheduler mantiene tiempos y reintentos; no decide el significado. El event log registra hechos de la aplicación, no una copia indiscriminada de la actividad del usuario. El modelo puede estar descargado cuando el coste de memoria lo justifique: eventos y tareas siguen siendo durables, y una propuesta pendiente se evalúa cuando vuelva a haber modelo/runtime.

### Contratos conceptuales

Antes de crear tipos, inspeccionar los existentes en DecisionPacket, `agenda`, `assistantMemory`, `userMemory`, episodios, scheduler y harness. Extenderlos sin duplicar la verdad.

| Contrato | Campos mínimos | Regla |
|---|---|---|
| `AgentEvent` | id, tipo, occurredAt, source, subjectId, payload tipado, schemaVersion | idempotencia por id; sin contenido privado innecesario |
| `Goal` | id, texto, estado, owner, prioridad, horizonte, source, updatedAt | diferenciar meta aprobada por el usuario de una sugerencia |
| `Observation` | eventId, resumen mínimo, confianza, permisos, expiresAt | sin permiso o caducada → no entra al razonamiento |
| `MemoryRecord` | id, dominio usuario/asistente, valor, evidencia, confianza, origen, TTL, estado | separar memoria personal del personaje y permitir corrección/olvido |
| `InitiativeProposal` | id, motivo, objetivo relacionado, evidencia, acción propuesta, expiry, dedupeKey | por defecto es una propuesta no ejecutada |
| `Approval` | proposalId, actionHash, scope, decision, expiresAt | aprobar una versión distinta de la acción no la autoriza |
| `ActionRun` | id, proposalId, idempotencyKey, status, result summary, timestamps | estados explícitos; retries no duplican efectos |

Si la persistencia actual no permite transacciones, migraciones y actualización atómica de estos datos, proponer un ADR de almacenamiento local antes de sustituirla. No mover datos existentes ni introducir una base de datos en el primer bloque.

## 3. Reutilización y límites del trabajo ya planeado

| Existente | Se conserva / extiende | No se debe inferir |
|---|---|---|
| DecisionPacket D0–D3 y capas de sistema | añadir señales de objetivos/eventos con razón y confianza | que todos los campos estén conectados a todos los flujos |
| Iniciativa N1, quiet hours, topes y snooze | usarla como salida del planificador con límites visibles | que N1 equivalga a observación persistente |
| `agenda` y main scheduler | almacenar seguimientos y vencimientos durables si el contrato actual los soporta | que timers en RAM sobrevivan al cierre/reinicio |
| Memoria dual, episodios, reconciliación y olvido | añadir procedencia, caducidad y vínculo a objetivos sin mezclar dominios | que «auto-harvest» signifique recuerdo correcto |
| Harness, allowlist, tickets y audit de archivos | reutilizar autorización y ejecución host-owned | que una propuesta del LLM sea consentimiento |
| Tray / notificaciones | entregar avisos aprobados y abrir conversación relacionada | que esté validado al salir, reiniciar o en build empaquetada |
| Idle review X9 | mantenerla como revisión local de bajo impacto con propuesta | que sea una política general de agencia |
| Orchestrator X0–X9 | seguir extrayendo módulos verticalmente | que “deflate completo” certifique continuidad persistente |
| Estabilidad Jarvis/companion G0–G7 | sus gates de archivos, memoria, agenda e imagen son prerequisitos | que un test unitario sustituya E2E o smoke manual |

Referencias vigentes: [DECISION-LAYER-AND-JARVIS-COMPANION.md](./DECISION-LAYER-AND-JARVIS-COMPANION.md) (arquitectura complementaria), [JARVIS-AGENT.md](./JARVIS-AGENT.md), [HARNESS.md](./HARNESS.md), [ROADMAP.md](./ROADMAP.md), [STATUS.md](./STATUS.md) y [CONTINUE-WRITING-STABILITY-PLAN.md](./CONTINUE-WRITING-STABILITY-PLAN.md). Los planes anteriores de memoria/estabilización y los checklists 0.10/0.11 se retiraron por estar sustituidos; su historial queda en Git.

## 4. Secuencia de bloques

Los bloques siguientes son hitos grandes que agrupan trabajo coherente. Cada uno se entrega en slices revisables: contrato/prueba, implementación, integración y validación. No mezclar varios dominios en un cambio indivisible solo para reducir el número de commits. Cada bloque tiene feature flag cuando cambia comportamiento visible y puede revertirse sin borrar datos.

**Regla de avance:** el gate del bloque actual debe pasar antes de abrir el siguiente. Los fallos preexistentes se registran contra una línea base, pero no se convierten en aprobaciones automáticas. Un riesgo crítico de privacidad, pérdida de datos o acción no autorizada bloquea el avance.

### B0 — Baseline, inventario de regresiones y contratos reales

**Objetivo:** saber qué funciona en el commit actual antes de añadir agencia.

- Congelar commit, plataforma, versión Node/npm, configuración de runtime y estado limpio/sucio.
- Ejecutar build, typecheck, suites selectivas y completas; guardar logs completos, códigos de salida, omitidos y errores agrupados.
- Inventariar capacidades con cinco estados: `implementada y E2E probada`, `implementada y probada en módulo`, `implementada no verificada en entorno`, `parcial`, `planeada`.
- Reproducir cada función reportada como rota con pasos, datos iniciales, resultado esperado/obtenido y clasificación: regresión, expectativa obsoleta, entorno, migración o indeterminado.
- Congelar una matriz de flujos actuales: respuesta normal, iniciativa/silencio, conversación tras reinicio, memoria usuario/asistente, agenda, notificación, lectura/continuación documental, aprobación/rechazo de tool, cancelación y salida.

**Pruebas:** comandos existentes (`npm run build`, `npm run typecheck`, `npm test`, `npm run release:check`, `npm run test:e2e` cuando su entorno esté disponible) más smoke manual de `SMOKE-0.12.md` y `COMPANION-SMOKE.md`.

**Salida:** tabla baseline con evidencia reproducible y lista de fallos priorizada. Si no puede reproducirse un reporte, dejarlo abierto; no adivinar ni corregir expectativas para silenciarlo.

#### Evidencia de ejecución — 2026-11-09

| Comando | Resultado | Evidencia / interpretación |
|---|---|---|
| `npm run build` | **PASS**, código 0 | Build Electron/Vite completado. |
| `npm run typecheck` | **FAIL**, código 2 | 396 diagnósticos TypeScript en 120 archivos. Principales: TS6133 (183), TS2322 (41), TS2339 (36), TS2345 (29); también hay símbolos inexistentes, imports/export incompatibles y tipos incompletos. Ejemplos observados: `humanize-host-reply.ts` refiere `ok`/`summary` no declarados y `context-eviction.ts` accede a `ingestComplete`, ausente en `DocReadingState`. |
| `npm test` | **FAIL**, código 1 | 146 archivos de prueba: 106 pasan y 40 fallan; 566 pruebas: 516 pasan y 50 fallan. Los fallos alcanzan conversación/memoria/iniciativa, documentos/continuación, identidad de imagen, proveedores/routing y otros módulos. También aparecen errores de entorno de pruebas (`localStorage is not defined`) y un import no resuelto (`./intimacy-memory`); no se atribuyen automáticamente a fallos de producción. |
| `npm run release:check` | **FAIL**, código 1 | `verify:step1` pasa. `smoke:step3` falla solo en la expectativa de que `buildDocumentsWithState` aparezca en `runChatOrchestrationTurn.ts`: la implementación actual delega a `turn-document-path.ts`, y la función está en `document-attach.ts`. Esto apunta a una comprobación estática desactualizada tras la extracción; se registra, no se modifica durante B0. |
| `npm run test:e2e` (sin activar) | **SKIP**, código 0 | Los 3 casos quedan omitidos por diseño si falta `KAWAII_E2E=1`; el resultado no se cuenta como aprobación. |
| `npm run dev` + E2E habilitado | **PASS**, 3/3 | El renderer respondió HTTP 200 y pasaron los chequeos de carga del `body`, presencia de input/wizard y ausencia del banner fatal. Fue necesario instalar Chromium de Playwright en el entorno. Es un smoke superficial de UI, no valida enviar mensajes, streaming, persistencia ni integraciones. |
| `git diff --check` | **PASS**, código 0 | Sin errores de whitespace al capturar el baseline. |

Los logs completos de la ejecución quedaron en `%TEMP%` como `kawaii-b0-build.log`, `kawaii-b0-typecheck.log`, `kawaii-b0-tests.log`, `kawaii-b0-release-check.log`, `kawaii-b0-e2e.log` y `kawaii-b0-e2e-live.log`; no se añadieron logs generados al repositorio.

**Inventario sustentado por esta ejecución:** hay build funcional; existen suites de módulo para chat/orquestación, memoria/companion, iniciativa, lectura documental, identidad de imagen y proveedores/model routing, pero el resultado de sus pruebas es mixto y no certifica el flujo integrado. El E2E disponible cubre solo la carga básica del renderer. No se asigna a una capacidad el estado “E2E probada” fuera de esos tres chequeos.

**Pendiente para cerrar B0:** no se ejecutaron los recorridos manuales de [SMOKE-0.12.md](./SMOKE-0.12.md) ni [COMPANION-SMOKE.md](./COMPANION-SMOKE.md), porque requieren validar el comportamiento real de la app, servicios/modelos y acciones del usuario. Tampoco se recibieron en esta ejecución pasos concretos para las regresiones recientes reportadas; deben añadirse a la matriz y reproducirse antes de clasificarlas. Por tanto, B0 tiene baseline automatizado registrado, pero su inventario funcional y diagnóstico manual siguen **incompletos**. No se corrigió código ni se rebajó ninguna expectativa.

#### Evidencia adicional — memoria e iniciativa, 2026-11-09

Se contrastaron los comentarios nuevos de [SMOKE-0.12.md](./SMOKE-0.12.md) y [COMPANION-SMOKE.md](./COMPANION-SMOKE.md) con código y con el registro local `backups/memory-write.log`. Este registro audita candidatos/escrituras y ejemplos breves; **no es una exportación del estado íntegro actual**.

- El registro contiene 213 eventos entre el 30 de octubre y el 9 de noviembre: 193 de `assistant` y 20 de `user`. Hay fragmentos narrativos/de roleplay guardados como gustos o hábitos de la asistente; del lado del usuario hay frases relacionales/narrativas que aparecen como gustos, favoritos de comida/bebida y facts. Esto confirma independientemente el comentario de A1: la recolección funciona, pero su precisión es insuficiente.
- El 9 de noviembre se registró el mismo conjunto de cuatro candidatos de gustos en tres eventos entre las 11:28:00 y 11:28:08; otro candidato también aparece en tres eventos entre las 11:24:08 y 11:24:18. No se asume que sea exactamente el mismo turno hasta seguir los call sites, pero sí es evidencia de escrituras redundantes que deben hacerse idempotentes.
- El campo `persistOk` del audit log no demuestra persistencia durable. `safeSettingsStorage` captura errores de `localStorage` sin devolver fallo al middleware; el colector comprueba principalmente el estado Zustand en RAM y el mirror también silencia sus errores. Por ello, el registro puede afirmar `true` sin confirmar una lectura posterior de la clave persistida.
- Hay más de un punto de recolección del mismo texto: éxito/parcial en `orchestratorRun.ts` y finalización/flush tardío en `postReplyFinalize.ts`. La respuesta puede pasar varias veces por el colector; el contrato actual no lleva un idempotency key por turno.
- El extractor de asistente acepta frases cortas con pocos filtros semánticos; likes sí tiene clasificación temática, pero hábitos usa filtros más débiles, relational solo un filtro genérico y límites/notas de voz no se validan con la misma evidencia. La recolección del usuario incluye una heurística de comida/bebida que puede tomar contexto cercano como alimento, replicar un mismo candidato en varias categorías y producir facts derivados.
- La revisión automática de consistencia vuelve a extraer de los últimos 40 mensajes del chat activo, sin usar metadatos de turno para excluir continuaciones, acciones de app o segmentos de roleplay. Repetir una extracción heurística no aporta evidencia independiente de que el hecho sea cierto.
- El LLM no consulta un índice de memoria por sí solo: el host preselecciona e inyecta contexto mediante reglas; los episodios usan coincidencia de tokens y peso por recencia. En conversación general puede entrar el primer gusto/favorito aunque no tenga relación con la consulta; en chats largos se añaden facts recientes por fallback. El uso del LLM actual es una extracción de asistente opcional en segundo plano, no recuperación semántica. No hay un contrato común de procedencia, confianza, vigencia o resolución de contradicciones que limite qué contexto llega al modelo.
- La iniciativa confirmada por el comentario A2 es un problema distinto de la memoria: en `useConversationInitiative.ts`, primero se usa `buildInitiativeDecisionMessages`, que no recibe objetivo, foco ni bloque de memoria. El bloque con objetivos y gustos se prepara solo para el segundo intento de generación, cuando el primer paso no produjo texto. Además, el paso de decisión instruye al modelo a preferir hablar tras una hora. Esto favorece mensajes genéricos y repetición, y no está conectado de forma fiable a retomar trabajo real. El reporte manual de “solo pregunta por cambiar la foto principal” queda como síntoma reproducido por el usuario, no como causa atribuida a una rama específica.

**Límite de inspección de datos:** la app Electron seguía abierta mientras se hizo esta revisión. La memoria vive en `localStorage` (`kawaii-settings-v2`) y el registro LevelDB pertenece a Chromium; no se leyó ni copió la base activa para evitar una lectura inconsistente. Por tanto, no se afirma haber validado cada valor que actualmente aparece en Ajustes → Memoria. Para cerrar esa verificación hace falta una exportación de solo lectura de ambas memorias y del mirror desde la app, con hora, versión y conteos; se debe comparar por identidad de registro/categoría y sin borrar ni corregir automáticamente.

#### Orden de corrección propuesto — memoria confiable antes de ampliarla

Estos slices son un track de calidad dentro de B1/B3; no se debe añadir más recolección ni iniciativa hasta que los gates M0–M3 pasen.

| Slice | Alcance | Gate verificable |
|---|---|---|
| **M0 — Snapshot y contención** | Exportar sin modificar `userMemory`, `assistantMemory`, mirror, episodios y archivo overflow; hacer backup, normalizar solo para comparar, reportar duplicados/contradicciones/origen desconocido. Evitar la lectura concurrente de LevelDB. No eliminar datos ni auto-“sanearlos” en segundo plano. Pausar la promoción automática de candidatos de baja confianza si puede activarse como flag reversible. | Export reimportable; conteos y hash del snapshot; diff de revisión legible; ningún registro cambia antes de aprobación. |
| **M1 — Una escritura por turno, evidencia y persistencia real** | Elegir un único punto post-finalización para recolectar respuesta completa; retirar los call sites redundantes o hacerlos idempotentes con `conversationId + assistantTurnId + extractorVersion`. Registrar candidato, lado, categoría, evidencia/turno, señal explícita, confianza, decisión y estado; no guardar conversación completa. `persistOk` solo es verdadero tras confirmar serialización y readback de almacenamiento; un fallo debe propagarse a UI/log y no quedar como éxito. Enriquecimiento LLM debe validar la misma evidencia y versión, y no reinsertar memoria olvidada/corregida por una tarea tardía. | Reintento, doble `onDone`, respuesta parcial y flush tardío producen una sola escritura; simulación de quota/fallo/rehidratación muestra error real; forget/correct vence a cualquier job atrasado. |
| **M2 — Precisión, separación de dominios y limpieza revisable** | Reemplazar la aceptación por longitud/listas negras con extracción contextual: rol correcto, primera persona literal, negación/corrección, distinción usuario/asistente, cita/adjunto/herramienta/continuación, texto narrativo y roleplay. Conservar evidencia mínima. Admitir auto-guardado solo para señales explícitas de alta confianza; resto queda como candidato revisable. Separar estable (identidad/preferencia/instrucción), relacional, meta/proyecto, episodio y estado temporal con caducidad; `userMemory` nunca se copia a `assistantMemory`. Sanear listas y archivos overflow con la misma política y previsualizar la migración antes de confirmarla. | Corpus anonimizado derivado de los falsos positivos del audit + positivos explícitos en español; medir precisión/recall por categoría y falsos cruces de identidad; ninguna frase escénica/temporal entra como preferencia estable; correcciones y olvido no reaparecen. |
| **M3 — Recuperación útil y acotada para el LLM** | Crear una consulta de memoria tipada desde el turno: identidad, preferencias, objetivo/proyecto, relación o episodio. Recuperar primero por filtros de dominio/estado/vigencia y luego por relevancia, evidencia/confianza y recencia; aplicar presupuesto de tokens. No usar fallback a “primer gusto/fact” si no hay match. Si se usa LLM para clasificar o rerankear, solo puede seleccionar IDs de candidatos suministrados por la app; el host verifica IDs, permisos y estado y el modelo no escribe la memoria durante retrieval. Mantener fallback determinista/local. | Tests muestran recuerdos relevantes, no irrelevantes; usuario y asistente no se confunden; conflictos se marcan y no se resuelven inventando; presupuesto estable en chat corto/largo y con el modelo apagado. |
| **M4 — Ampliar objetivos/progreso y reanudar iniciativa** | Con M1–M3 estables, conservar `Goal` explícito con estado, fuente, aceptación, progreso, último avance y siguiente paso; añadir episodios con evidencia y caducidad en vez de convertir el chat entero en facts. El gate de iniciativa debe descartar primero permisos, quiet hours, snooze, duplicados, falta de progreso útil y modelo ausente; después elegir un objetivo elegible con DecisionPacket y ofrecer pregunta/propuesta/silencio. El perfil visual nunca es un nudge por defecto sin relación con una petición pendiente. | Escenarios sintéticos cubren proyecto retomado, meta completada, corrección, silencio, reinicio, falta de modelo y rechazo; iniciativa cita el objetivo/avance real o calla, no repite una plantilla y no ejecuta acciones. |

**Validación transversal:** cada slice incluye pruebas unitarias, integración de persistencia/rehidratación y un E2E que recorra envío → finalización → extracción → revisión → recuperación en turno posterior. Añadir métricas de precisión por campo (no solo cantidad de recuerdos), tasa de promoción/rechazo, duplicados, fallos de readback y pertinencia de recuperación. Mantener fixtures sin PII; los extractos del registro real no deben copiarse a tests ni commits sin anonimización. Las suites de memoria que fallaron en B0 son parte del baseline y no se deben marcar “resueltas” hasta volver a pasar: `assistant-memory`, `assistant-memory-b2`, `assistant-memory-reconcile`, `collect-assistant-memory`, `companion-memory-b5-b6` y `user-memory`.

### Estado de implementación M0–M4

#### Cierre M0 — `rev.iz` (2026-11-23)

- Criterio de aceptación M0 cubierto en código: export reimportable, hash SHA-256, preview sin mutación, apply solo con `confirm: true`, análisis de duplicados/contradicciones/archivos sparse, UI de aprobación en `UserMemoryPanel`.
- Mirrors y archivos de archivo se exportan para auditoría; **no** se reescriben en import automático (el usuario confirma solo el bloque `settingsStore`).
- LevelDB concurrente: la memoria activa de companion vive en settings/persistencia de app, no en un LevelDB de usuario concurrente en este track; no hay lector LevelDB paralelo que mutue en segundo plano.
- **M1–M4 siguen abiertos.**

### Estado de implementación M0–M4

Se aplicó una primera pasada secuencial de contención y lógica; **M0–M4 no están cerrados**. No se modificó, migró ni saneó la memoria activa del usuario.

| Slice | Implementado en esta pasada | Pendiente para cerrar el gate |
|---|---|---|
| **M0** | Snapshot versionado con SHA-256 cuando Web Crypto está disponible; exportación de campos de memoria, mirrors/backups conocidos y archivos de archivo; revisión automática en reposo y revisión manual sin escrituras. El snapshot real compartido el 2026-11-09 se validó localmente; no se modificó ningún recuerdo. | El snapshot no contiene los archivos de archivo (la fuente reporta archivo inexistente) y el proyecto no implementa importación/reimportación de snapshots. Revisar manualmente las pocas señales de posible contaminación antes de cualquier saneamiento; no se confirmó la fuente de archivo ni se probó restauración. |
| **M1** | Recolección centralizada tras finalización; ledger persistente acotado por `conversationId + assistantTurnId + extractorVersion`, escrito junto con la memoria; doble finalización/reintento omitidos y respuestas parciales no promovidas; readback de settings y recibo. | Falta una prueba E2E real tras reinicio y una prueba de concurrencia/cuota usando la persistencia Zustand real. El ledger conserva los 512 recibos recientes. |
| **M2** | Se inhibe aprender gustos desde peticiones de imagen/escena y roleplay; actividades se admiten como gusto si responden a una pregunta explícita; se ajustó la extracción de gustos y normalización de tiempo. | La extracción sigue siendo heurística: faltan procedencia/confianza por candidato, cola de revisión y migración de archivos overflow con vista previa. |
| **M3** | Se retiraron fallbacks que inyectaban gustos o facts sin relación léxica, incluso en saludos/chats largos. | La búsqueda sigue siendo léxica; falta consulta tipada, scoring por vigencia/confianza, presupuesto medido y pruebas con modelo apagado. |
| **M4** | La iniciativa requiere una señal de seguimiento antes de invocar el modelo; objetivos/foco se incorporan al contexto; solo se envía una respuesta que cumpla `MENSAJE: ...` o `SILENCIO`. | Faltan estados durables de objetivo/progreso, DecisionPacket, pruebas de permisos/snooze/reinicio y E2E; el parser estricto puede silenciar respuestas de modelos que no respeten el formato. |

**Validación de esta pasada:** `npm run build` pasó; `git diff --check` pasó; el conjunto focalizado ejecutó 41 pruebas: 39 pasaron y 2 siguen fallando (`resolveMirrorVsStore` con timestamps separados por 100 ms, dentro de la tolerancia de 1 s del código actual, y la prueba conocida de repetición de “Gracias”). `npm run typecheck` sigue fallando con 381 diagnósticos; el baseline B0 registrado tenía 396, por lo que la reducción no equivale a aprobación y no se debe atribuir cada diferencia a esta pasada sin un diff de diagnósticos. No se completó E2E ni revisión de snapshot.

#### Evidencia de snapshot real y nueva ejecución de pruebas — 2026-11-09

- El snapshot de esquema 1 se pudo parsear; su SHA-256 coincide con el payload canónico exportado. No se guardó ni copió contenido personal a este documento.
- `settingsStore` y el readback de `kawaii-settings-v2` coinciden en las memorias de usuario y asistente, episodios, relación y estados de ánimo. El mirror de asistente coincide por campo con `assistantMemory` y tiene el mismo `updatedAt`.
- El snapshot incluye un backup de usuario y el backup de migración de episodios. Las fuentes `user` y `assistant` de archivos de archivo reportan archivo inexistente; por ello la exportación no prueba que exista un archivo adicional que debiera haberse incluido.
- La revisión estática encontró señales heurísticas que ameritan revisar algunas entradas de memoria estable y un duplicado exacto entre categorías del lado usuario. Estas señales no bastan para declarar una entrada falsa; no se borró ni corrigió nada. Los registros de ánimo incluidos ya habían vencido al momento de exportarse; `activeMoods` los excluye de la recuperación, aunque permanecen en el snapshot y en el estado exportado.
- La inspección confirma integridad y consistencia entre las fuentes incluidas, pero **no** prueba reimportación: no hay importador de snapshots en el código actual. M0 queda parcial hasta que se decida cómo validar la integridad del archivo faltante y se revise cualquier candidato de saneamiento, siempre con copia y aprobación explícita.
- En `rev.hy`, con Node `v24.19.0` y npm `12.0.2`, `npm run build` pasó. `npx vitest run src/core/conversation` ejecutó 34 archivos / 169 pruebas: 158 pasaron y 11 fallaron. Los fallos reproducidos abarcan parsers de snooze, expectativas de PIN/prompt de memoria y un símbolo de test inexistente (`hasMemorySignal`), reconciliación mirror/store, deduplicación de repetición “Gracias” y dos expectativas de `context-window`. Son evidencia de bloqueos actuales, no evidencia suficiente para atribuir todos a M0–M4.
- `npm run typecheck` sigue fallando en el baseline actual e incluye errores en `user-memory.test.ts` y `orchestratorRun.ts`, además de deuda en otros módulos. No se declara cerrado el gate de tipos. La ejecución no hizo E2E ni interacción con la memoria activa aparte de analizar el snapshot proporcionado.

#### Avance M1 — recibo durable de extracción, 2026-11-09 (`rev.hz` → `rev.ia`)

- Se eliminó la deduplicación exclusivamente en RAM de `postReplyFinalize`. La clave determinista incluye conversación, burbuja final del asistente y versión del extractor.
- Memoria del asistente y recibo se guardan en la misma actualización del settings store; el colector comprueba estado y readback persistido antes de reportar éxito. Si el extractor no encuentra una señal, persiste también el recibo para que los reintentos no vuelvan a procesar ese turno.
- Los recibos se limitan a los 512 turnos recientes. Respuestas finalizadas con `limited` no se usan como evidencia de memoria; una respuesta completa posterior aún podrá recolectarse.
- El export de snapshot ahora conserva el ledger para inspección, sin copiar texto de conversación.
- Pruebas nuevas: clave estable/validación, límite del ledger, actualización atómica memoria+recibo, readback fallido por cuota y segundo intento del mismo turno. Selector: 7 pruebas pasan en 3 archivos.
- Build de la app pasa. `npm run typecheck` continúa fallando por baseline, entre otros diagnósticos preexistentes en el esquema de perfil y un import sin uso en `UserMemoryPanel`; no se reportaron errores nuevos en los módulos del ledger/colector/finalización.
- M1 sigue abierto: no se ha hecho E2E en Electron con cierre/reinicio real ni se ha probado el middleware Zustand bajo crash entre persistencia y callback. No afirmar exactly-once ilimitado: la garantía cubre el ledger retenido (últimos 512 recibos).

#### Avance incremental M2/M4 — filtro de contexto y pausa explícita, `rev.ia`

- El extractor de usuario no convierte identidad, gustos, facts u otros datos de un mensaje con marcadores explícitos de roleplay/narración física en memoria biográfica estable. Si el mismo texto declara directamente una preferencia relacional (p. ej. cercanía/afecto), conserva solo esa señal como nota emocional; no guarda los detalles escénicos. La preferencia directa fuera de ese contexto sigue extrayéndose. Es una barrera heurística acotada, no reemplaza procedencia/confianza por candidato ni el corpus de precisión/recall requerido para cerrar M2.
- “Recuerda: …” acepta los dos puntos que ya forman parte del uso natural del comando. El prompt de memoria refuerza integrar solo contexto pertinente con naturalidad.
- El parser de iniciativa solo trata “silencio” como pausa cuando acompaña una orden explícita; reconoce “no me hables/escribas”, “dame N minutos” y “espera N horas/minutos” con duración en la confirmación. Menciones de silencio compartido o poético quedan fuera.
- Se corrigió el import faltante de `hasMemorySignal` en el test de memoria; no se modificaron ni se depuraron datos personales del snapshot.
- Validación final `rev.ia`: focalizadas **26/26 PASS**; suite de conversación + idempotencia **172/176 PASS**, con 4 fallos en reconciliación mirror/store, repetición “Gracias” y dos expectativas de `context-window`; `npm run build` **PASS**; `git diff --check` **PASS**. `npm run typecheck` **FAIL**, 379 diagnósticos (la ejecución previa reportó 381; sigue sin aprobarse y no se atribuye toda la diferencia a este slice). No se hizo E2E de reinicio. M0–M4 continúan abiertos y los fallos de baseline siguen visibles.


#### Avance incremental M0 — análisis puro de snapshot, `rev.ic`

- `createMemorySnapshot` ahora deep-clona las fuentes (structuredClone) para garantizar que el caller nunca se muta.
- Nuevo `analyzeMemorySnapshot`: inspección pura que reporta duplicados en arrays comunes (likes, facts, etc.) y orígenes nulos; no modifica el snapshot.
- Nuevo `verifyMemorySnapshot`: valida schemaVersion=1 y, si hay sha256, comprueba integridad del payload canónico (sin el hash) para preparar reimportación segura.
- Tests unitarios cubren no-mutación, detección de duplicados y rechazo por hash mismatch.
- M0 sigue parcial: falta importador completo, reporte de contradicciones más rico, manejo de archivos overflow y validación de LevelDB concurrente. No se tocó data real.
- No se ejecutó build/typecheck/E2E en este slice (entorno de validación limitado); se recomienda correr `npm test -- src/core/conversation/memory-snapshot.test.ts` y build antes de merge.
- M0–M4 continúan abiertos. Siguiente bloque seguro recomendado: B1 (barreras de regresión con fakes) + cierre de M0 export/import sin mutación.


#### Avance incremental M0 — preview de importación pura, `rev.id`

- Nuevo `previewMemoryImport(currentSources, snapshot)`: verifica integridad (schema + hash) y, solo si pasa, devuelve `proposedSources` deep-cloned con los sources del snapshot aplicados donde difieren.
- Nunca muta los argumentos. Los `changes` reportan `replace` o `skip`. El caller (UI o comando) debe mostrar el preview y aplicar solo tras aprobación explícita.
- Tests cubren: snapshot inválido → no cambio; inputs no mutados; reemplazo selectivo; skip de idénticos.
- M0 más cerca de “export reimportable sin mutación previa”. Pendiente: UI de aprobación, manejo de archivos overflow, contradicciones más ricas, LevelDB concurrente. No se tocó data real.
- Validación en este entorno limitada; se recomienda `npx vitest run src/core/conversation/memory-snapshot.test.ts` y typecheck local.
- M0–M4 continúan abiertos. Siguiente bloque seguro: B1 barreras de regresión (fakes/E2E) antes de más iniciativa o recolección.

### B1 — Barrera contra regresiones del producto existente

**Objetivo:** proteger contratos actuales antes de extenderlos.

- Convertir los casos esenciales de la matriz B0 en pruebas de integración usando proveedores, reloj, scheduler, storage y notificaciones falsos.
- Añadir E2E para el camino real: enviar → streaming → postReplyFinalize → guardar → rehidratar → mostrar; y para aprobación/rechazo de acción.
- Verificar cancelación, timeout, modelo apagado, proceso reiniciado, storage corrupto, cuota llena y respuesta incompleta.
- Añadir prueba de wiring/import en el arranque para módulos que el bundle necesita; CI debe fallar si un test requerido se omite.
- Mantener por separado fallos preexistentes y regresiones nuevas mediante comparación contra el baseline de B0.

**Gate:** build y tests del área pasan; E2E esencial no está omitido; fallos conocidos tienen dueño/issue y no se ocultan con `|| true`, skips silenciosos o expectativas debilitadas.

#### B1-F — Slice de archivos en carpetas administradas (implementación parcial; rev.kd)

**Estado:** navegación, lectura bajo petición y mutaciones con aprobación en carpetas administradas ya están implementadas. Las pruebas unitarias e IPC focalizadas pasan; la validación real de Electron continúa abierta.

**Razón:** el objetivo de producto ya promete acciones de archivo consentidas, pero los documentos describían como terminados inventario, permisos y edición sin reflejar que la biblioteca es plana y que los contratos UI↔IPC no son equivalentes.

**Alcance inicial:** solo carpetas administradas por Kawaii bajo `userData`. Crear una navegación acotada y paginable para subcarpetas; no recorrer el disco completo. La app muestra metadatos primero y solo lee un documento si el usuario lo pide, respetando topes de tamaño/contexto. Operaciones de escritura, mover, copiar, renombrar y papelera deben mostrar un preview y requerir aprobación humana de la acción exacta. La autorización se valida en main y se invalida si cambian operación, origen o destino.

**Hallazgos que motivaron el slice (confirmados en el checkout rev.ka; corregidos en esta implementación):**
- `files:listLibrary` enumera solo entradas del primer nivel de siete subdirectorios y recorta cantidad; no ofrece navegación recursiva ni paginación.
- `trustedFileRoots` está en el esquema y se reenvía desde renderer para algunas operaciones, pero no tiene flujo visible de selección/revocación. La emisión del ticket de mutación solo acepta `userData`, por lo que las raíces externas no completan el flujo.
- El ticket de mutación guarda `dest`, pero `consumeMutationTicket` no lo compara; la aprobación no queda ligada al destino real.
- `apply_file_edit` traduce un argumento `confirm:true` a la confirmación IPC; esa bandera aportada en el flujo de tool no constituye por sí misma aprobación humana en UI.
- Las pruebas encontradas entonces solo cubrían helpers de frontera de ruta; ahora `files-ipc.test.ts` verifica listado/lectura acotados, rechazo de rutas externas, destino exacto, uso único del ticket, rechazo de fuente modificada y rechazo de `confirm:true` como autorización.

**Fuera de alcance:** carpetas externas arbitrarias, shell, recursión ilimitada y lectura automática de documentos. Un bloque futuro puede añadir carpetas elegidas con selector nativo, consentimiento revocable y política de acceso separada.

**Gate de salida:** pruebas unitarias para path traversal, sibling-prefix, symlink/junction, canonicalización y expiración de ticket; IPC para destino/operación exactos, uso único y fuente editada; aprobación/rechazo/cancelación, no sobrescritura, errores de disco y smoke E2E Electron. El build debe pasar y los nuevos diagnósticos de tipo de los módulos cambiados deben ser cero; typecheck global se reporta contra baseline, no se oculta. La guía actual es [SMOKE-0.12.md](./SMOKE-0.12.md).

**Siguiente paso:** ejecutar el smoke de Electron con archivos sintéticos, completar cualquier caso `FAIL` y registrar evidencia. Después, separar del baseline los 36 fallos de assertions de la suite completa antes de ampliar B2/M4.

### B2 — Modelo de estado, migraciones y persistencia durable

**Objetivo:** representar continuidad de forma versionada sin perder settings, chats, memoria, agenda ni bibliotecas.

- Auditar `settingsStore`, character store, chats, episodios, memoria, agenda y backup/recovery. Elaborar mapa de fuente de verdad y mecanismo de persistencia actual.
- Definir contratos mínimos de `Goal`, `AgentEvent`, `Observation`, `InitiativeProposal` y estado de ejecución.
- Especificar migraciones idempotentes, validación de esquema, backup previo, rollback/recovery y política de retención antes de cambiar storage.
- Persistir un registro acotado de eventos/tareas y checkpoints de trabajo. Usar almacenamiento transaccional solo tras ADR que compare opciones locales y soporte del stack actual.
- Guardar resúmenes/refs, no prompts completos, imágenes o conversaciones por defecto. Datos sensibles requieren consentimiento y controles separados.

**Automático:** migrar datos viejos/nuevos repetidamente, exportar/importar, crash entre pasos, backup/restore, deduplicación, consistencia de versiones y límites de tamaño.
**Gate:** migración de fixture previo preserva datos; segundo arranque no repite migración ni duplica eventos; rollback/recovery demostrado.

### B3 — Objetivos y memoria con procedencia

**Objetivo:** que “lo que estamos intentando lograr” sobreviva al chat sin convertir inferencias en hechos.

- Mantener separados: objetivo declarado, objetivo aceptado, tarea activa, memoria estable, episodio contextual y propuesta inferida.
- Reutilizar memoria dual y agenda; enlazar cada recuerdo/objetivo a fuente, fecha, confianza, estado y mecanismo de corregir/olvidar.
- Permitir revisión del resumen y estado de una meta; no dejar que inferencias no confirmadas se conviertan en compromisos permanentes.
- Establecer expiración para señales contextuales y evitar que el historial de episodios recupere información caducada como vigente.

**Gate:** declarar, retomar, completar, pausar, corregir y olvidar objetivo; comprobar separación de memorias y persistencia después de reiniciar.

### B4 — Observación local opt-in y event-driven

**Objetivo:** dar contexto entre conversaciones sin vigilancia ni sondeo costoso.

- Implementar primero fuentes que la app ya conoce (objetivos, agenda, progreso de documentos iniciados, salud de sus capas, acciones explícitas del harness).
- Para cada fuente, UI de permiso, alcance, propósito, retención, pausa y borrado. Opt-in explícito por fuente; default apagado para nueva observación.
- Capturar cambios por eventos/temporizadores acotados, no poll continuo ni captura de pantalla. No inferir que una aplicación está abierta si no existe señal permitida.
- Marcar freshness y confianza. Eventos tardíos, duplicados, inválidos o sin autorización se descartan con razón auditable.

**Gate:** cada evento puede rastrearse a una fuente autorizada; revocar un permiso detiene la ingesta y borra/retiene datos según la elección visible del usuario.

### B5 — Decisión de iniciativa: silencio, pregunta o propuesta

**Objetivo:** conectar objetivos y observaciones con iniciativa útil, reutilizando N1/DecisionPacket.

- Un filtro determinista descarta primero: evento repetido, objetivo ya cerrado, observación caducada, quiet hours, snooze, límite diario, app ocupada, modelo no disponible o bajo beneficio esperado.
- Solo candidatos restantes llegan al DecisionPacket/modelo residente. La personalidad y relación deciden si hablar y el contenido; `SILENCIO` explícito es válido, y cualquier respuesta natural no vacía se conserva aunque el modelo omita `MENSAJE:`. El parser solo descarta contenido vacío o residuos inequívocos de prompt/análisis; nunca convierte una plantilla local en iniciativa enviada.
- La salida validada puede ser texto de chat, silencio o una propuesta tipada; nunca texto libre que autoejecute una tool. `reasoning` no sustituye al canal visible `content`.
- Contexto mínimo y explicabilidad: relación con un objetivo, evidencia resumida, razón de contacto y momento de vencimiento.
- Exigir que la propuesta pueda ser rechazada, pospuesta, silenciada por fuente o desactivada globalmente. Los rechazos e ignorados reducen frecuencia con una regla explícita, no se interpretan como consentimiento.
- El modelo cargado se usa cuando está disponible y el candidato pasa los filtros; la memoria ocupada por sí sola no justifica una inferencia periódica.

**Gate:** escenarios iguales producen decisiones reproducibles con reloj/modelo falsos; personalidad, respuesta corta, silencio, salida vacía, proveedor caído, quiet hours y backoff pasan pruebas; persistencia/reinicio queda en B6.

**I4 — Autodiagnóstico local (avance rev.ki):** Ajustes → Tester puede analizar determinísticamente hasta 250 eventos recientes del scheduler y proveedores locales. La UI presenta una causa probable, evidencia acotada y siguiente paso; el lector con lista permitida no expone prompts/conversaciones y no invoca un LLM. Sigue pendiente validar logs reales de LM Studio/Ollama, mejorar correlación causal y cubrir la UI en Electron. La reparación guiada/aprobada permanece en I5.

### B6 — Scheduler, tray y reanudación después de reinicio

**Objetivo:** que seguimiento y notificación se ajusten a un contrato honesto de ciclo de vida.

**Avance parcial (rev.kh):** el scheduler conversacional guarda cooldown, backoff, límite diario local, última evaluación/envío y lease pendiente en `userData/initiative-scheduler-v1.json`. Usa revisión CAS, escritura atómica, ID idempotente en el mensaje y reconciliación al reiniciar. El cambio no mantiene el scheduler activo con la app cerrada; aún requiere smoke de reinicio Electron/Windows y pruebas de carreras/errores de almacenamiento.

- Definir diferencias de ventana minimizada, app en bandeja, salida explícita, crash, cierre de sesión y apagado del sistema.
- Persistir trabajos y leases; al arrancar, recuperar vencidos, deduplicar entregas, aplicar expiración y evitar tormenta de notificaciones.
- Persistir última evaluación, cooldown/backoff, límite diario y claves idempotentes; recuperar vencidos con una decisión nueva y evitar reevaluación inmediata después de `SILENCIO`.
- Notificación profunda conserva `goalId`/`proposalId`/conversación y valida que el objeto siga vigente al abrir.
- Decidir mediante ADR qué se garantiza con scheduler interno y qué requiere mecanismo del SO. Mostrar claramente la limitación si el proceso está cerrado.

**Gate:** exactly-once lógico bajo entrega al menos una vez (idempotency key); prueba en Windows empaquetado para tray, notificación, click, snooze, cancelación y reinicio.

La ejecución por etapas, el contrato de personalidad, las señales de diagnóstico y el límite de reparación segura están detallados en [INITIATIVE-STABILITY-PLAN.md](./INITIATIVE-STABILITY-PLAN.md).

### B7 — Ejecución de acciones con autorización exacta

**Objetivo:** convertir propuestas aprobadas en tareas host limitadas y recuperables.

- Reutilizar harness, allowlist, path-boundary, mutation tickets, confirmación y audit log; el renderer/LLM no es autoridad de permisos.
- Ejecutar acciones de lectura inocuas solo dentro de fuente/alcance consentidos. Escritura/borrado/externas requieren confirmación explícita por acción salvo política preautorizada, estrecha, revocable y probada.
- Vincular aprobación a parámetros exactos, destino, hash, expiración e idempotency key; revalidar permiso al ejecutar.
- Mostrar vista previa/diff, estado `pending/running/succeeded/failed/cancelled`, resultado y rollback cuando aplique.
- No habilitar shell arbitrario, código libre, instalar software silencioso, autoeditar la app ni autoampliar permisos.

**Gate:** tests de rechazo, acción modificada tras aprobación, replay, duplicado, ruta traversal/symlink, fallo parcial y cancelación no causan efecto no autorizado.

### B8 — Interfaz de continuidad y control del usuario

**Objetivo:** que la presencia sea comprensible, no sorprendente.

- Panel de objetivos activos, último progreso, próximas revisiones, fuente de señal y estado de seguimiento.
- Centro de propuestas/notificaciones con `por qué ahora`, `qué evidencia`, `qué pasará`, `aprobar`, `rechazar`, `posponer`, `silenciar` y `olvidar`.
- Indicador inequívoco de observación activa y controles globales/por fuente; historial exportable/borrable sin revelar secretos.
- Mantener la voz companion en el texto, no en la pantalla de permisos: la autorización debe ser neutral y específica.

**Gate:** prueba de usabilidad con alguien que no implementó la función; entiende permiso, fuente, efecto y cómo pausar/revocar sin leer documentación.

### B9 — Evaluación, rollout y optimización de recursos

**Objetivo:** demostrar que la iniciativa mejora continuidad sin penalizar estabilidad, privacidad o experiencia.

- Feature flag inicial apagada para nuevas fuentes y acciones. Rollout interno → opt-in beta → expansión solo con gates aprobados.
- Dataset sintético/local de secuencias: señal útil, irrelevante, repetida, antigua, contradictoria, opt-out, app cerrada, modelo ocupado, restart/crash.
- Métricas locales agregadas y opt-in: propuestas mostradas/aceptadas/pospuestas/rechazadas, duplicados, falsos seguimientos, fallos y latencia. Nunca exportar contenido privado por defecto.
- Medir RAM/VRAM, CPU, wakeups, uso de disco, latencia y consumo de batería en reposo y al evaluar. Presupuesto por dispositivo; reducir o descargar modelo cuando exceda límites.
- Objetivos de producto se fijan antes del experimento; no calibrar umbrales mirando solo ejemplos exitosos.

**Gate:** no pérdida de memoria ni acciones no autorizadas; no duplicados tras restart; se cumple el presupuesto de recursos acordado; tasa de intervenciones molestas dentro del umbral acordado con el usuario.

## 5. Prevención de regresiones: política de cambio y gates

### Por qué se rompen funciones (evidencia y alcance)

Esto es un diagnóstico de proceso, no una explicación causal de cada síntoma. No se proporcionó una lista concreta de funciones rotas; B0 debe reproducir cada caso antes de adjudicar causa.

| Evidencia observada en el repo | Riesgo que implica | Control requerido |
|---|---|---|
| El último commit inspeccionado, `9dd8b61` (2026-11-07), toca 64 paths en varias áreas: streaming/documentos, memoria, iniciativa, imágenes, IPC/UI y documentación. | Cuesta aislar qué cambio rompió un flujo; varias regresiones pueden ocultarse en el mismo commit/revisión. No prueba que cada archivo tenga un defecto. | Slices verticales por contrato/flujo; test antes de modificar; commits/revisiones pequeños con causa y gate. |
| El historial documentado contiene correcciones explícitas: `rev.hu` restauró `initiative` que faltaba y repuso fallback; `rev.hs` corrigió `await import` en callback sync y reasignación de `const`; `rev.hj` corrigió lote de imagen `[3,2,3]` a `[1,2,3]`; `rev.hk` fijó referencia canónica, prompts contradictorios y fail-closed. | Imports/wiring, límites sync/async, colecciones mutables y prompts construidos en etapas son puntos con contratos implícitos y alto radio de impacto. | Smoke de arranque/imports, tests de integración del flujo completo, typecheck/build en cada cambio y validación del payload justo antes del proveedor. |
| El changelog registra `rev.hv` (iniciativa solo LLM, fallback de plantilla eliminado) seguido por `rev.hu` (módulo faltante restaurado y fallback reintroducido). | El comportamiento de iniciativa cambió entre revisiones cercanas y el fallback fue parte del contrato de disponibilidad. | Tests explícitos para modelo ausente/timeout/resultado SILENCIO y decisión documentada sobre fallback permitido; no esconder fallos con texto genérico. |
| `SMOKE-0.12.md` aún tiene casos P0/P1 sin marcar. `tests/e2e/smoke.spec.ts` comprueba shell/input/banner fatal, no los recorridos de continuidad, memoria o agencia. | Build/unit tests no detectan roturas visibles entre IPC, store, scheduler, UI y reinicio. | Hacer que CI exija E2E de recorridos críticos; “skip” debe aparecer como pendiente, nunca como verde. |
| Documentos conservan estados/versiones distintos: `MISSION.md` dice que algunas capacidades están planificadas, mientras `CAPABILITIES-0.12.md` las describe como implementadas; el plan de estabilización cita un baseline histórico. | Se pueden modificar interfaces ya disponibles o asumir que una capacidad está verificada cuando solo existe parcialmente. | B0 crea inventario de estado con evidencia; ROADMAP enlaza la fuente canónica y los snapshots históricos se etiquetan como tales. |
| Los errores reportados no especifican función/reproducción y el árbol actual está limpio en el baseline inspeccionado. | No es válido culpar a un commit o declarar resueltas regresiones no reproducidas. | Guardar repro/telemetría mínima, revisión exacta y comportamiento esperado/obtenido antes del fix. |

### Gate obligatorio para cada slice

1. Enunciar una sola hipótesis y contrato afectado; guardar reproducción o test fallido antes del fix cuando sea viable.
2. Confirmar llamadas, reexports, imports, IPC/preload, tipos y persistencia que participan en el flujo.
3. Añadir/actualizar unit test del módulo y test de integración de productor → consumidor; para una ruta visible, actualizar E2E.
4. Ejecutar selector dirigido, `npm run build`, gates de tipo/calidad exigidos por baseline y `npm run release:check` según alcance.
5. En prueba con error, abortar, reiniciar y migrar datos: asegurar estados recuperables, no duplicate side effects, UI finalizada y mensajes explícitos.
6. Actualizar changelog/docs/status solo con evidencia ejecutada; anotar plataforma/modelo cuando un test manual dependa de ellos.
7. Revisar `git diff` y superficie tocada; no mezclar refactor masivo, cambio de política y feature en el mismo slice.

Si `typecheck` global ya falla, registrar baseline comparable, corregir primero diagnósticos nuevos de archivos tocados y mantener una lista de deuda preexistente. No afirmar que pasó por usar `typecheck:gate` reducido.

## 6. Matriz de aceptación de producto

| ID | Escenario | Éxito |
|---|---|---|
| P1 | Usuario retoma un proyecto tras días | Kawaii enlaza objetivo y progreso reales, reconoce incertidumbre y pregunta si se desea continuar. |
| P2 | No hay evento útil / quiet hours / snooze | Permanece en silencio; no usa el modelo por un tick vacío. |
| P3 | Evento duplicado o antiguo tras reiniciar | Se deduplica o caduca; no aparece seguimiento repetido. |
| P4 | Usuario desactiva fuente o iniciativa | No se vuelve a leer/usarla hasta nuevo consentimiento. |
| P5 | No hay LLM disponible | Estado se conserva; no inventa recomendación ni bloquea chat normal. |
| P6 | Propuesta de editar/mover/borrar | Explica acción exacta; espera aprobación; rechazo no causa cambios. |
| P7 | Aprobación expirada o acción modificada | Se solicita aprobación nueva; no se ejecuta la versión alterada. |
| P8 | Reinicio/actualización/crash durante tarea | Recovery idempotente; resultado y estado visibles; sin pérdida ni doble efecto. |
| P9 | Conversación companion con tarea clara | Completa primero la tarea; conserva tono sin desviar a RP o iniciativa social. |
| P10 | Memoria corregida/olvidada | Store, prompt y vista reflejan la corrección; no reaparece desde backups/episodios sin aviso. |

## 7. Guía de continuación para otra IA

Este plan es autocontenido. Para continuar sin acceso a conversaciones previas:

1. Lee este documento y luego `docs/ROADMAP.md`, `docs/STATUS.md`, `docs/DECISION-LAYER-AND-JARVIS-COMPANION.md` y el documento del bloque asignado.
2. Confirma la revisión real y `git status`; la revisión del encabezado es histórica, no una suposición sobre el checkout futuro.
3. Identifica el primer bloque sin evidencia de salida. No empieces directamente por una feature posterior.
4. Inspecciona código/test actuales; no confíes en que las rutas de archivos o estados de la tabla siguen iguales.
5. Implementa un slice de ese bloque solamente, conservando compatibilidad y migraciones; no limpies cambios ajenos.
6. Ejecuta los gates del bloque y devuelve: revisión inicial/final, archivos, decisiones, comandos/códigos de salida, pruebas omitidas/fallidas, pasos manuales, riesgos restantes y próximo bloque desbloqueado.
7. Si falta acceso a archivos/modelos/hardware, no afirmes éxito: deja el gate como pendiente e indica la evidencia exacta que necesita la persona.

**Estado al publicar este plan:** arquitectura y orden documentados; no se implementaron aquí objetivos persistentes nuevos ni observadores. Siguiente paso: B0, incluyendo los casos concretos de regresiones que el usuario observe y el estado actual de pruebas.

## 8. Investigación y referencias técnicas

Patrones usados para diseñar el plan; no se propone añadir estas bibliotecas como dependencia:

- [LangGraph: Persistence](https://docs.langchain.com/oss/python/langgraph/persistence) distingue checkpoints de estado corto por hilo de stores para datos durables entre hilos; explica reanudación y recuperación ante interrupciones. Aplicación aquí: estado conversacional/tareas y memoria a largo plazo son capas distintas; la persistencia en RAM no satisface reanudación después de reiniciar.
- [Microsoft Durable Functions overview](https://learn.microsoft.com/en-us/azure/durable-task/durable-functions/durable-functions-overview) describe workflows con estado, checkpoints, retries y recovery. Aplicación aquí: tareas durables, recuperación y reintentos idempotentes; Kawaii puede implementarlos con su scheduler/store local sin adoptar Azure.
- [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework) plantea gestión de riesgos y evaluación a lo largo del diseño, desarrollo y uso. Aplicación aquí: permisos, fuentes, evidencia, evaluación y revisión continua forman parte del producto, no de un parche al final.
- [OpenAI image generation guide](https://developers.openai.com/api/docs/guides/image-generation) y [xAI Imagine](https://docs.x.ai/developers/model-capabilities/imagine) sirven de referencia comparativa para flujos conversacionales/edición, pero no demuestran que un sistema local deba observar el equipo ni que una API externa garantice identidad.

Estas fuentes describen patrones y capacidades; los gates de este documento deben validarse contra el runtime real de Kawaii.

## C — Continuar escribiendo (estabilidad)

**Problema original:** respuestas cortadas podían repetirse o producir una segunda burbuja; el auto-continue también podía activarse sobre respuestas conversacionales utilizables. El estado actual ya conserva una sola burbuja, pero faltaba cerrar su relación con memoria.

| Slice | Estado actual |
|---|---|
| **C0** Corpus | Pruebas puras cubren cortes, respuestas conversacionales, mid-word, deduplicación y fragmentos repetidos; seguir ampliándolo con casos de runtime. |
| **C1** Política | `decideContinueWriting` es la política común de offer/auto/none. |
| **C2** Misma burbuja | `streamPrefix` y el ID del mensaje original se conservan; el fragmento se fusiona en la misma respuesta. |
| **C3** Auto-continue | Solo ocurre con señal de límite/incompletitud y una vez; no por una respuesta breve normal. |
| **C4** Prompt y anti-eco | Pide únicamente texto nuevo; el host fusiona/deduplica el fragmento. |
| **C5** Separación documental | Hay aislamiento en el orquestador; falta validar el cruce lectura-documento/escritura en un recorrido completo. |
| **C6** Smoke manual | Pendiente: provocar un corte con pocos tokens, continuar y verificar una sola respuesta legible y el estado del botón. |

**Rev.ka — memoria sobre la respuesta canónica:** la recolección, revisión LLM, ánimo del asistente y actualización relacional esperan a que la respuesta fusionada sea elegible como completa. La continuación no vuelve a procesar el ánimo/episodio del usuario; la extracción de intimidad se evalúa sobre la conversación visible, excluyendo instrucciones `[APP]`. El turno visible previo se pasa por separado y el recibo conserva idempotencia por conversación y burbuja.

**Siguiente gate:** C5/C6 manual/integrado, además del E2E de memoria tras reinicio requerido por M1. No declarar el flujo cerrado únicamente por pruebas unitarias/build.

