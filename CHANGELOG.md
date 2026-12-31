## 0.12.0-beta rev.kn

- **M4 UI:** panel de memoria con objetivos durables (aceptar, estado, avance, siguiente paso, borrar).
- **Sincronía:** alta/baja de meta actualiza `goals[]` y `durableGoals` juntos; migración one-shot al abrir el panel; clear borra ambos.
- **Cableado:** mismos helpers pure de `memory-goals` que usa iniciativa/retrieval (sin lista huérfana).

## 0.12.0-beta rev.km

- **M4 pure (objetivos durables):** módulo `memory-goals` con estado (active/paused/completed/abandoned), progreso, siguiente paso y aceptación. Migra `userMemory.goals` string sin inventar avances.
- **Cableado:** retrieval tipado indexa `durableGoals`; prompt selectivo inyecta `[OBJETIVOS_DURABLES]` en turnos de metas; iniciativa usa títulos elegibles (solo active+accepted), con fallback a strings legacy.
- **Sin recolección nueva:** extracción solo con frases explícitas (`mi meta es` / `mi objetivo es`); no convierte deseos casuales en metas.
- **Validación:** tests M4 + suites memoria/documentos relacionadas.

## 0.12.0-beta rev.kl

- **Lectura de archivo adjunto:** el modo leer-y-recordar declara que el archivo **ya** está en el turno; prohíbe pedir de nuevo el texto/archivo; inyecta muestra del inicio.
- **Host:** `[ARCHIVO_YA_DISPONIBLE]` tras carga fresca; `[DOCUMENTO_SIN_TEXTO_UTIL]` si el adjunto no trajo texto legible.

## 0.12.0-beta rev.kk

- **Reintento durable del revisor de memoria:** se persisten hasta 40 referencias a conversación/mensaje y una huella SHA-256 del contenido semántico de memoria (excluye timestamps de actividad); nunca se copia texto de usuario/asistente a la cola. Al iniciar y cada 30 s, la app reanuda como máximo una revisión vencida cuando el chat está libre.
- **Backoff y límites:** reintentos exponenciales (1 min a 1 h), máximo 12 intentos y expiración a los 14 días. Los cambios de memoria, IDs de fuente inexistentes, cola corrupta o fingerprint no verificable detienen/rechazan la reanudación con diagnóstico acotado.
- **Cableado/validación:** runtime levantado desde `AppShell`; prueba de reinicio con texto ausente de la cola y rehidratación del chat desde disco. 87 pruebas focalizadas de memoria, build y `git diff --check` pasan; el typecheck global sigue bloqueado por diagnósticos existentes. Smoke Electron con proveedor local pendiente.

## 0.12.0-beta rev.kj

- **Revisor LLM de memoria del usuario:** fallos temporales, modelo ausente, espera ocupada y readback fallido ya no cierran el turno como completado. Se conserva una cola solo en memoria, limitada a 40 turnos, y se reintenta como máximo un turno pendiente junto al actual en la siguiente respuesta completada.
- **Seguridad de concurrencia y procedencia:** cambios concurrentes terminan la revisión sin reescribir memoria; los hechos recuperados guardan conversación y mensaje del usuario cuando está disponible. El revisor recibe la respuesta del asistente anterior solo como contexto.
- **Diagnóstico/recuperación:** resultado y recuentos se registran sin prompt, respuesta ni muestras; las escrituras verificadas se reflejan en el log estructurado de memoria. «Mi fruta favorita» habilita la revisión explícita de favoritos.
- **Validación:** 86 pruebas focalizadas aprobadas en 11 suites y `npm run build` aprobado. `npm run typecheck` continúa bloqueado por diagnósticos de tipos en varias áreas del proyecto.

## 0.12.0-beta rev.ki

- **Autodiagnóstico de iniciativas:** Ajustes → Tester analiza hasta 250 eventos locales del scheduler y runtime, con findings deterministas, evidencia mínima y siguientes pasos.
- **Privacidad y límites:** el IPC lee un tail acotado y expone solo campos permitidos; prompts, respuestas y contenido arbitrario del JSONL se excluyen. La correlación de fallos de proveedor se etiqueta como contextual cuando no hay ID común.
- **Sin reparaciones automáticas:** no se invoca LLM ni se modifican ajustes; reparación guiada con confirmación sigue pendiente (I5).
- **Cobertura/documentación:** 8 pruebas nuevas para reglas y lectura IPC con lista permitida y tamaño acotado; 50 pruebas focalizadas pasan en 11 suites y `npm run build` pasa. `npm run typecheck` sigue bloqueado por diagnósticos preexistentes; falta smoke visual de Electron y validar contra logs reales.

## 0.12.0-beta rev.kh

- **Iniciativas durables (I3 parcial):** cooldown, backoff, contador diario local, última evaluación/envío y leases se guardan en un archivo dedicado de `userData`, versionado y escrito de forma atómica.
- **Sin duplicados por reintento/reinicio:** revisión CAS serializa actualizaciones; el intento se persiste antes del LLM, el mensaje incluye su ID idempotente y se fuerza el flush del historial antes de confirmar el envío. Al arrancar, los mensajes se reconcilian con leases activos/vencidos.
- **Fallo explícito y seguro:** estado corrupto, conflicto o error de escritura detiene nuevas generaciones y deja diagnóstico sin prompts/respuestas. No se guarda contenido conversacional en el archivo de estado.
- **Pruebas/documentación:** pruebas de estado, reconciliación y expiración; smoke manual ampliado para reinicio e intento interrumpido. El scheduler sigue sin ejecutarse con la app cerrada; falta validar el ciclo real en Electron/Windows.

## 0.12.0-beta rev.kg

- **Iniciativas por personalidad:** el modelo puede responder con texto natural breve sin `MENSAJE:` o elegir `SILENCIO`; el parser no convierte menciones de “silencio” dentro del mensaje en una decisión de callar. Reasoning privado no se usa como burbuja y se retira el descarte por eco parcial.
- **Scheduler y fallos:** no mantiene sondeo si no hay conversación activa; aplica cooldown mínimo y backoff exponencial acotado ante respuesta vacía, fallo o modelo local ausente. El silencio elegido espera el intervalo de iniciativa.
- **Modelo local correcto:** reutiliza el último modelo solo si su proveedor fue Ollama/OpenAI-compatible local; propuestas app-owned requieren composición del LLM antes de enviarse.
- **Contexto temporal:** se elimina la capa temporal duplicada del turno y la franja del día se calcula en la misma zona horaria formateada.
- **Diagnóstico y documentación:** se registran esperas de backoff sin prompts/respuestas; se añade el plan de iniciativa estable y se amplía el smoke manual. Persistencia tras reinicio y reparación guiada continúan pendientes.
- **Validación:** 41 pruebas focalizadas pasan y `npm run build` pasa. `npm run typecheck` sigue bloqueado por deuda global previa; no reporta errores en el hook de iniciativa, su módulo core ni el contexto temporal. Hay diagnósticos existentes en otras áreas del orquestador y en el límite de proyecto del alias `@shared/version`.

## 0.12.0-beta rev.kf

- **Lectura DOCX:** los `.docx` nuevos usan `read_and_remember` por defecto; la lectura progresiva explícita y una sesión progresiva ya iniciada conservan su comportamiento.
- **Resumen sin ruido en chat:** el turno visible pide una sola síntesis global. El REDUCE de fondo solicita JSON validable con resumen global y memorias breves por capítulo; el índice canónico se genera después de persistir esa refinación. Se marca el estado refinado para no repetir llamadas sin cambios y se protegen actualizaciones concurrentes.
- **Memoria pertinente:** las consultas posteriores usan el índice y capítulos relevantes guardados, sin volver a inyectar el texto completo. Mencionar «el libro» o preguntar qué dice no abre por sí solo la extracción; releer/citar explícitamente sí puede abrir la fuente.
- **Extracción controlada:** adjuntos con texto legible no se extraen otra vez; la reparación necesita una ruta de fuente conocida y deja de buscar originales solo por nombre.
- **Verificación:** suites documentales/contexto focalizadas y build pasan; typecheck global continúa bloqueado por diagnósticos preexistentes, sin errores nuevos en los flujos de memoria documental tras la corrección de nullabilidad.

## 0.12.0-beta rev.ke

- **Aislamiento de memoria íntima:** `INTIMACY_*` queda fuera de recuperación tipada y anclas generales; `buildRelationshipStageRules` ya no inyecta hechos. La memoria se conserva y solo la capa específica la añade cuando lo autoriza `DecisionPacket`.
- **Consistencia entre espejo y store:** `partitionAssistantLikes` preserva `updatedAt`, evitando que la migración borre la señal de antigüedad antes de resolver qué fuente es más reciente.
- **Auditoría de snapshots:** análisis recursivo de fuentes anidadas, duplicados/contradicciones normalizados y hechos largos; las advertencias no contienen el texto privado y no modifican datos.
- **Contexto y pruebas:** expectations alineadas a los umbrales de contexto y al resumen que `packContext` recibe explícitamente; se amplía la prueba manual de memoria.

## 0.12.0-beta rev.kd

- **Pruebas IPC de archivos:** cubren inventario/lectura acotados, rechazo de rutas externas, tickets exactos de movimiento y edición, uso único y rechazo si cambia el original.
- **Runner de pruebas del sistema:** los checks consumidos por Ajustes se renombran de `*.test.ts` a `*.checks.ts`; siguen cargándose desde la UI, pero Vitest deja de descubrirlos como suites vacías.
- **Smoke manual:** checklist actual para P0, continuación, plugins, B1-F, memoria e iniciativa; resultados anteriores quedan explícitamente como históricos.
- **Roadmap/estado:** B1-F pasa de propuesto a implementación parcial con IPC automatizado; el smoke real de Electron sigue pendiente.

## 0.12.0-beta rev.kc

- **B1-F archivos (slice implementado; validación Electron pendiente):** `list_library` muestra las carpetas administradas y permite navegación de un nivel por llamada con paginación; la biblioteca UI puede entrar/subir carpetas.
- **Límites y aprobación:** lectura de texto y mutaciones quedan confinadas a las carpetas administradas bajo `userData`. Las mutaciones muestran preview y no sobrescriben destinos existentes; las ediciones muestran el diff completo. Tickets de un solo uso, caducables y vinculados a operación, origen/destino/nombre, hash del contenido nuevo y hash del original revisado; `confirm:true` no autoriza escrituras.
- **Seguridad de rutas:** `resolveCanonical` resuelve el ancestro existente más cercano para bloquear escapes por symlinks/junctions en segmentos intermedios que aún no existen.
- **Pruebas/documentación:** pruebas de navegación/paginación, symlinks, frontera de rutas y tickets; pasos manuales añadidos a `docs/SMOKE-0.12.md`. Pendiente smoke real de Electron.

## 0.12.0-beta rev.kb

- **Documentación de archivos y plan:** se alinean el objetivo de producto, estado y diseño del agente con las capacidades verificadas. Se propone B1-F para estabilizar navegación, límites de carpetas y aprobación antes de ampliar las tools; sin cambios de comportamiento de archivo en esta revisión.

## 0.12.0-beta rev.ka

- **Memoria + continuación:** no promover la respuesta del asistente, programar revisión LLM ni avanzar la relación mientras siga incompleta; al completarla, usar el texto fusionado y el turno visible original, nunca la instrucción interna `[APP]`.
- **Idempotencia:** la recolección completa conserva el recibo por conversación y burbuja estable, incluido el caso de continuación.
- **Rendimiento UI:** `ImageGenPanel` usa selectores acotados de Zustand, y su callback de cierre estable evita renders provocados por cambios ajenos al panel.
- **Documentación:** roadmap, estado, versión y referencias de archivo alineados; se retiran planes sustituidos y documentos de release antiguos.

## 0.12.0-beta rev.jz

- **C2 + C4 continuar escribiendo:**
  - Continuar escribe en el **mismo mensaje** con `streamPrefix = prior` (sin burbuja temporal permanente).
  - Prompt C4: solo tramo nuevo; cola/última línea como contexto no copiable.
  - `stripPriorHead` refuerza anti-eco (prior completo + párrafos repetidos).
  - Post-proceso: `extractContinueFragment` → `buildContinuedContent` → `recoverContinuedBubble`.
  - Tests anti-eco C2/C4.

## 0.12.0-beta rev.jy

- **C2 continuar escribiendo:** al continuar, el fragmento nuevo se fusiona en el mensaje original vía `buildContinuedContent`/`stitchContinuation` y se borra la burbuja temporal si hay texto útil nuevo (sin eco permanente de párrafo). Si no hay fragmento útil, se conserva la burbuja de continuación.

## 0.12.0-beta rev.jx

- **Fix stitchContinuation:** tras dedupe de solape, no pegar palabras (`frase` + `y más`); solo une sin espacio en cortes mid-word reales (`un`+`iverso`).

## 0.12.0-beta rev.jw

- **C1 + C3 continuar escribiendo:**
  - `decideContinueWriting` única política (`none` | `offer` | `auto`); `limited` cuenta como corte de proveedor.
  - Auto-continue en `useChat` **solo** si `decision === 'auto'` (sin fallback laxo).
  - Botón en `MessageBubble` usa la misma política (no `looksIncomplete` suelto).
  - Tests de gate ampliados.

## docs

- Plan **C** continuar escribiendo documentado (roadmap + CONTINUE-WRITING-STABILITY-PLAN).

## 0.12.0-beta rev.js

- **T3 sesión / app ausente (durable):**
  - `session-presence` puro: foreground, background, session open, gaps.
  - Settings: `lastAppForegroundAt`, `lastAppBackgroundAt`, `lastSessionOpenAt`.
  - `useAppBoot`: marca apertura de sesión y visibilitychange.
  - `buildTemporalAwarenessBlock` + `turn-system-layers` inyectan pausa de app ≥15 min.
  - Tests `session-presence.test.ts`.

## 0.12.0-beta rev.jr

- **M2 corpus + cola de revisión:**
  - `memory-provenance-corpus.test.ts` (casos ES auto/review/reject).
  - `memory-review-queue` puro (enqueue, resolve accept/reject).
  - `collectAssistantMemoryFromReply` expone `reviewCandidates`; collector los guarda en `memoryReviewQueue` (settings soft).
  - UI en `UserMemoryPanel`: aceptar / descartar candidatos ambiguos sin auto-persistir.

## 0.12.0-beta rev.jq

- **T conciencia temporal (pure + wire):**
  - `buildTemporalAwarenessBlock` + `pickFreshWeatherLine` en `local-time-context`.
  - Cada turno inyecta bloque **compacto** (hora/día + silencio desde assistant-done).
  - Modo **full** si el usuario pregunta hora/clima/planes; clima solo si fresco (<3h).
  - `turn-system-layers` ya no omite el reloj en saludos casuales.
  - Tests `temporal-awareness.test.ts`.

## 0.12.0-beta rev.jp

- **Fix selective:** `buildUserMemoryPrompt` (texto vacío) vuelve a incluir **Anclas** pinned; el retrieve tipado no duplica identidad ni omite pins.

- **M3 wire:** `buildSelectiveUserMemoryPrompt` prioriza `retrieveTypedMemory` (dominio + presupuesto; sin primer-gusto; greeting limpio).
- **Orquestador:** preguntas `assistant_self` inyectan solo ítems tipados del asistente.
- **Docs:** `STATUS.md` / `ROADMAP.md` apuntan al plan canónico; eliminados docs históricos 0.10/0.11; banners SUPERSEDED en planes de memoria/estabilización previos.

## 0.12.0-beta rev.jo

- **M3 pure — retrieval tipado de memoria:**
  - `memory-typed-retrieve`: `classifyMemoryQueryKind`, índice de ítems con id/dominio/lado, score por relevancia+confianza, presupuesto de caracteres.
  - Sin fallback a «primer gusto/fact» cuando no hay match (greeting no inyecta likes).
  - `assistant_self` solo devuelve preferencias del asistente; el resto filtra lado usuario.
  - `buildSelectiveUserMemoryPrompt` aplica filtro greeting vía M3.
  - Tests unitarios. UI corpus M2, M1 E2E Electron, M4 siguen abiertos.

## 0.12.0-beta rev.jn

- **M2 provenance test fixes:** negación reconoce «ya no te gusta» / «olvida eso»; narrativa de escena no se promociona a `stable` por preferencias en el reply ajeno al claim.

## 0.12.0-beta rev.jm

- **M2 pure — procedencia/confianza de candidatos de memoria:**
  - Módulo `memory-provenance`: dominio, provenance, confidence, decision (`auto_persist` | `review` | `reject`).
  - Rechaza image/scene requests, negaciones y narrativa escénica sin preferencia explícita.
  - Auto-persist solo señales explícitas de alta confianza.
  - `collectAssistantMemoryFromReply` aplica `drop-reject` antes del reconcile (sin ampliar recolección).
  - Tests unitarios M2. M1 E2E Electron y corpus precisión/recall siguen abiertos.

## 0.12.0-beta rev.jl

- **Fix M1 tests:** exporta `buildAssistantMemoryTurnKey` + `ASSISTANT_COLLECTOR_EXTRACTOR_VERSION` desde el módulo puro de idempotencia; el test m1 ya no importa el collector (evita localStorage en Node).

## 0.12.0-beta rev.jk

- **M1 pure cerrado:** harness `memory-m1-restart-harness` simula reinicio (JSON round-trip), readback, crash-after-memory-before-receipt, failPersist y late-collect-after-forget. Tests 5/5 PASS. No muta store real; gate+collector+forgotten ya cableados en revisiones previas. M1 E2E Electron real sigue abierto.

## 0.12.0-beta rev.jj

- **D3 consistencia visible/oculta del elenco documental:**
  - Pestaña **Documentos** en memoria: lista personajes/lugares indexados (solo lectura) + «Olvidar elenco» (conserva progreso de capítulos).
  - Snapshot M0 exporta `docEntityIndexes` (auditoría; sin texto del libro).
  - Import sigue sin auto-escribir el índice (solo settings con confirm); mirrors/archives/docEntityIndexes omitidos en apply.
  - Helpers en `documentReadingStore`: `listDocEntityRosters`, `clearDocEntityIndex`, `exportDocEntityIndexesForSnapshot`.

## 0.12.0-beta rev.ji

- **D2 recuperación de elenco en el turno:**
  - `rebuildDocEntityIndexFromFullText` / `resolveDocEntityGrounding` (puro).
  - Prioridad en prompt: elenco → resumen rodante → essentials.
  - Si el índice está vacío y hay texto del adjunto/historial, reindexa y persiste en `DocReadingState`.
  - Si pregunta por personajes y no hay roster ni texto: bloque honesto (no inventar).
  - Sin ampliar biografía ni iniciativa.

## 0.12.0-beta rev.jh

- **Build fix:** string literal roto en `runChatOrchestrationTurn` (D0 inyección PROGRESO_LECTURA_GUARDADO) — comilla sin cerrar por salto de línea.

## 0.12.0-beta rev.jg

- **D1 fix extracción de elenco:** los nombres junto a palabras de lugar (`bosque`, `plaza`…) ya no se clasifican como lugares. Por defecto son personajes; lugar solo con señal toponímica fuerte. Corrige tests `merge` / `markSliceRead`.

## 0.12.0-beta rev.jf

- **D1 índice durable de entidades de documento:**
  - Módulo puro `document-entity-index` (personajes/lugares, merge por nombre, evidencia y tramos).
  - `markSliceRead` actualiza `DocReadingState.entityIndex` (persiste con el store de lectura; no depende del summary truncado).
  - `buildRollingReadingBlock` / essentials incluyen elenco.
  - Ingest `read_and_remember` también fusiona el índice.
  - No escribe `userMemory.people`; sin ampliar biografía ni iniciativa.

## 0.12.0-beta rev.je

- **D0 memoria de lectura (consulta personajes):**
  - `document-query-intent`: detecta preguntas de elenco/personajes/progreso sin exigir la palabra «libro».
  - DecisionPacket: `hasDocReadingState` + story query → `task=docs` e `inject.docs`.
  - Orquestación: inyecta `buildRollingReadingBlock` + `essentialsFromDocState` ante esas consultas.
  - `userMemory` injecta hechos `DOC_*` con el mismo criterio.
  - `mapSliceToFacts`: deja de promover «Pues/Pero/Cuando…» como nombres.
  - Sin ampliar recolección biográfica ni iniciativa.

## 0.12.0-beta rev.jd

- **Lectura → iniciativa:** `formatDocReadingProgressHint` inyecta en el memoryBlock de iniciativa tramos ya leídos (store `docReading`), sin volcar el libro.
- **Iniciativa — anti-fuga de meta:** `looksLikeInitiativeMetaDump` + `parseInitiativeDecision` rechazan:
  - residuos de plantilla (`<seguimiento concreto>`, `MENSAJE: <…>`);
  - scratchpad en inglés (`Last message from`, `current task`, `She needs to…`);
  - deliberación sin mensaje al usuario.
  - Un `MENSAJE:` válido en español sigue pasando. Sin ampliar recolección.

## 0.12.0-beta rev.jc

- **M1 forgotten durable (bloque seguro):**
  - Ledger `assistantMemoryForgottenReceipts` (settings, máx. 512) + helpers puros `appendForgottenTurnReceipt` / `isTurnReceiptForgotten`.
  - `decideMemoryWrite` / `shouldCollectForTurnReceipt` consultan forgotten; collect tardío → `late-after-forget`.
  - Collector: tras write con ops de forget/correct, marca el `turnReceipt` en forgotten y lo quita de receipts.
  - `scheduleLlmAssistantMemoryEnrich` recibe `turnReceipt` y no reescribe si está forgotten.
  - Schema + `MEMORY_SETTINGS_SOURCE_KEYS` actualizados. Sin ampliar recolección ni iniciativa.

## 0.12.0-beta rev.jb

- **Versión unificada:** `src/shared/version.ts` y `src/renderer/src/shared/version.ts` en `jb` (fuente única de revisión).
- **M1 gate cableado al collector (bloque seguro):**
  - `decideMemoryWrite` puro (evento único); `simulateMemoryWriteGate` lo compone; `shouldCollectForTurnReceipt` es el helper del collector.
  - `runAssistantMemoryCollector` consulta el gate antes de extraer: duplicado/retry → skip; reply vacío → `partial-skipped`.
  - Sin ampliar recolección ni iniciativa; sin mutar el contrato de persistencia existente.
  - Tests pure gate + helper; el test de idempotencia del collector (fake store) sigue validando “una sola escritura por turno”.

## 0.12.0-beta rev.ja

- **M1 pure contract model:** `simulateMemoryWriteGate` (modelo multi-evento, tests). Gate de runtime aún no cableado (hecho en rev.jb).

## 0.12.0-beta rev.iz

- **M0 cerrado (snapshot memoria):**
  - Export solo lectura (ya existía) + **import con preview** y **confirmación explícita**.
  - `applyMemoryImport` / `previewMemoryImport` no mutan inputs; sin `confirm` no escriben.
  - `analyzeMemorySnapshot`: contradicciones like/dislike y preferredName≠userName; avisos de archivos overflow/unavailable.
  - `settingsPatchFromAppliedSources`: aplica solo campos de settings; mirrors/archives quedan omitidos (solo lectura en el JSON).
  - UI en panel de memoria: Importar snapshot → lista de cambios → Confirmar / Cancelar.

## 0.12.0-beta rev.iu

- **Rendimiento de UI:** la lista lateral deja de suscribirse a cada cambio del contenido de los chats; el borrador del chat ya no dispara trabajo de lectura documental por carácter.
- Los campos de texto de ajustes agrupan escrituras durante la edición. La persistencia evita sincronizaciones de identidad, visuales y backups rotativos cuando el cambio no afecta esos datos.
- Componentes estables del chat y callbacks del shell evitan renders provocados solo por overlays o actualizaciones del padre.

## 0.12.0-beta rev.it

- **Panel de plugins visible:** el menú emergente ahora se apila por encima de los mensajes del chat en lugar de quedar oculto detrás de las burbujas.

## 0.12.0-beta rev.is

- **Iniciativas + thinking:** no se desactiva el razonamiento en decisiones.
  - El cliente **espera** (timeout 60s) la respuesta completa.
  - `content` = respuesta/decisión; `reasoning_content` = thinking aparte.
  - Si `content` viene vacío, se parsea `MENSAJE:` / `SILENCIO` desde el reasoning (sin mezclarlo como burbuja de chat).
  - `parseInitiativeDecision` localiza la etiqueta tras la prosa de pensamiento.

## 0.12.0-beta rev.iq

- **Persistencia de ajustes (prioridad):**
  - `lastUserEditAt` en cada `update` de settings.
  - Recovery ya no pisa ediciones del usuario con backups “más ricos” visualmente.
  - `isNearDefaultWipe` / `mergeSettingsPreferRecent`: la personalidad y texto reciente ganan.
  - `backupSettingsNow` en cada edición explícita (último cambio primero).
- **Chats:** `remove(id, { archiveToMemory: true })` compacta y guarda `CHAT_ARCHIVO` en userMemory (base modular; UI puede ofrecer la opción).

## 0.12.0-beta rev.ip

- **B1 + M0 (bloque seguro):**
  - `applyMemoryImport`: aplica preview solo con `confirm: true`; deep-clone; no muta inputs ni snapshot.
  - Tests de regresión B1: lectura completa preservada, clave estable, auto-doc timer cancelable.
  - No amplía iniciativa ni recolección automática.

## 0.12.0-beta rev.io

- **Build fix:** `scheduleDocAutoContinue` / `cancelPendingDocAutoContinue` por import estático — `onDone` no es async; se eliminó `await import` que rompía Vite/esbuild.
- Incluye rev.im (cancelar auto-lectura en charla/write-continue) y rev.in (lectura completa no se reinicia sola).

## 0.12.0-beta rev.il

- **Iniciativas con continuidad propia:** aunque no haya metas guardadas, el LLM puede iniciar una conversación natural desde el historial y la relación; la ausencia de tareas ya no equivale a silencio obligatorio.
- **Enrutamiento local corregido:** las iniciativas usan el runtime configurado y su endpoint correcto (`localOpenAIBaseUrl` para LM Studio o `localBaseUrl` para Ollama). Se elimina el fallback cruzado que enviaba `/v1/chat/completions` a Ollama y provocaba 404; además se sanea UTF-16 inválido antes de serializar mensajes, como ya hace el proveedor OpenAI-compatible.
- **Diagnóstico persistente y privado:** la app guarda eventos del timer, gates y solicitudes/respuestas HTTP locales de LM Studio/Ollama en `userData/diagnostics/local-runtime.jsonl`. No incluye prompts, respuestas ni cuerpos de error; el archivo rota al superar 512 KB y está listado en rutas de diagnóstico.

## 0.12.0-beta rev.ik

- **Iniciativas desacopladas de la memoria de metas:** el ciclo LLM ya no se omite si otro sistema limpia `goals` o `currentFocus`; decide con el contexto reciente y puede guardar silencio si no hay seguimiento concreto.
- Cambios del modelo/runtime local reprograman la evaluación de iniciativas. Errores inesperados del ciclo se registran y reprograman el timer para que no quede detenido.

## 0.12.0-beta rev.ij

- **Memoria del usuario más selectiva:** saludos y preguntas no relacionadas ya no reciben inventarios de gustos, metas, personas, apariencia ni anclas irrelevantes; las instrucciones estables se limitan y los datos repetidos entre identidad, foco y continuidad se reducen.
- **Revisión con LLM local:** tras turnos con señales explícitas de memoria, el modelo local puede proponer hechos estructurados sin reescribir lo ya capturado. Solo se aceptan campos respaldados por palabras del usuario; escenas/roleplay, datos ambiguos y contenido no fundamentado se descartan. Si la memoria cambia durante la revisión, el resultado no se aplica.
- Los estados de ánimo pasajeros dejan de duplicarse como datos permanentes; permanecen en la memoria temporal con vencimiento.
- La recuperación del archivo ya no rellena consultas normales con líneas recientes arbitrarias; conserva un fallback pequeño para solicitudes explícitas de recuerdo.
- Tests de regresión para extracción conservadora y recuperación sin coincidencias.

## 0.12.0-beta rev.ii

- **Iniciativas redactadas por el LLM:** se eliminó el fallback de frases predefinidas; si no hay texto válido del modelo, no se envía una iniciativa.
- Las propuestas internas (apodo, guardarropa, cumpleaños e intimidad) conservan sus metadatos/controles, pero el texto visible se redacta con el LLM. Sus estados solo se guardan tras obtener ese texto.
- **LM Studio sin preflight del renderer:** las generaciones de iniciativas usan el proxy local IPC (`localHttp`) como las solicitudes normales del proveedor; se respeta el timeout explícito de cada solicitud local.

## 0.12.0-beta rev.ih

- **Rendimiento de streaming:** la detección de degeneración sobre el texto acumulado se limita a intervalos de 120 ms o 256 caracteres nuevos; el pintado evita repetir ese análisis completo.
- El render incremental queda limitado a ~30 actualizaciones por segundo; la barra de cercanía solo observa el último texto del usuario, no la lista completa de mensajes.
- **Documentos a demanda:** charla normal ya no escanea adjuntos históricos ni rehidrata/reextrae documentos. Solo se consulta el origen al adjuntar un documento o pedir explícitamente su lectura/continuación.
- El contexto excluye directivas APP de lectura antiguas y sus extractos largos; el tramo actual se vuelve a inyectar solo cuando la lectura está activa.

## 0.12.0-beta rev.ig

- **Lectura de documento no se cuela en charla/continuación:**
  - `Continuar escribiendo` ya no fuerza escena íntima ni el siguiente capítulo.
  - `sanitizeMessagesForWriteContinue` colapsa la cadena de sistemas APP de lectura en el historial.
  - Chat puro o write-continue suspende UI de lectura; «sigue» solo avanza el libro si la lectura no está suspendida.

## 0.12.0-beta rev.if

- **Tiempo de hilo en iniciativas:** pivote = fin de la última respuesta del asistente (`stream-done`), no el inicio del stream.
  - `resolveThreadTimeAnchors` / `buildThreadTimeGapOneLiner` en `local-time-context.ts`.
  - N1 + mensaje de iniciativa reciben `hoursSinceAssistantDone` + hint de silencio real.

## 0.12.0-beta rev.ie

- **Chat coherente (sin basura de continuación/escena):**
  - `shouldOfferContinueWriting`: no «Continuar» en burbujas cortas que terminan en coma hablada; solo cortes reales.
  - Escena: el turno casual/relacional/romántico baja la fase; soft-tokens del historial ya no reabren narración física solos.

## 0.12.0-beta rev.id

- **M0 incremental — Import preview pure (no mutation):**
  - Nuevo `previewMemoryImport`: verifica snapshot y propone `proposedSources` deep-cloned; nunca muta inputs.
  - Caller aplica solo tras aprobación explícita; cambios reportados (replace/skip).
  - Tests cubren rechazo de snapshot inválido, no-mutación y reemplazo selectivo.
  - M0 más cercano a cierre de export/import sin side-effects; M0–M4 siguen abiertos. Siguiente bloque seguro: B1 barreras de regresión.


## 0.12.0-beta rev.ic

- **M0 incremental — Snapshot analysis pure:**
  - `createMemorySnapshot` deep-clones sources (nunca muta al caller).
  - Nuevo `analyzeMemorySnapshot`: reporta duplicados en likes/facts/etc. sin tocar datos.
  - Nuevo `verifyMemorySnapshot`: comprueba schema + hash para reimportación segura.
  - Tests cubren no-mutación, detección de duplicados y verificación de integridad.
  - Siguiente: B1 barreras de regresión + corpus M2; M0–M4 siguen abiertos.

## 0.12.0-beta rev.ib

- **Iniciativas reparadas (E2E lógico):**
  - Separados cooldown real (`lastInitiativeSentRef`) y ancla de agenda (`scheduleAnchorRef`); ya no se reinicia el cooldown en cada respuesta del asistente.
  - N1 acepta `MENSAJE:` y texto libre del modelo (antes se descartaba el mensaje sin etiqueta estricta).
  - Si el LLM no responde: presencia mínima (`pickInitiativeNudge`), no silencio eterno.
  - Política pura en `initiative.ts`; timer/envío en el hook (modular).

## 0.12.0-beta rev.ia

- **M2 — Memoria del usuario:** el extractor no promociona identidad, gustos ni datos estables desde texto que identifica explícitamente roleplay o narración física; una preferencia relacional explícita se conserva como nota emocional, no como biografía.
- **M4 — Pausa de iniciativa:** los comandos explícitos de espera y silencio reconocen duración; menciones conversacionales de “silencio” ya no pausan iniciativas por accidente.
- El prompt de memoria pide integrar los recuerdos pertinentes con naturalidad.
- **M1 — Idempotencia durable:** cada extracción de memoria del asistente guarda un recibo por conversación/turno/versión junto con la memoria, con readback de `kawaii-settings-v2`.
- Reintentos y doble finalización del mismo turno se omiten; respuestas marcadas como parciales no promueven recuerdos.
- El snapshot de memoria incluye el ledger de recibos para facilitar auditoría y restauración futura.

## 0.12.0-beta rev.hz

- **M1 — Idempotencia durable:** cada extracción de memoria del asistente guarda un recibo por conversación/turno/versión junto con la memoria, con readback de `kawaii-settings-v2`.
- Reintentos y doble finalización del mismo turno se omiten; respuestas marcadas como parciales no promueven recuerdos.
- El snapshot de memoria incluye el ledger de recibos para facilitar auditoría y restauración futura.

## 0.12.0-beta rev.hy

- **Cercanía conversacional:** el turno actual determina si continúa un momento afectuoso; mensajes previos ya no mantienen una escena física activa.
- **Interfaz:** reemplazadas las etiquetas y acciones de “escena” por cercanía, pausa afectiva y retorno al chat.
- **Prompts y persistencia:** priorizan diálogo natural y no reactivan narración física solo por señales antiguas.

## 0.12.0-beta rev.hx

- **Boot:** restaurados módulos core faltantes desde el repo (assistant-memory, dual-memory, etc.).
- **Continuar escribiendo:** vuelve a **burbuja separada** (sin coser en el mismo mensaje) para coherencia.
- Escena no se queda pegada si el turno es solo relacional/casual.

## 0.12.0-beta rev.hw

- **Modos de conversación naturales:** casual / relacional / romántico suave / escena.
- Confianza o cariño ya no activan “en escena” ni formato de juego de rol.
- Prompts en español de México; la escena solo con señales claras o continuación explícita.

## 0.12.0-beta rev.hv

- **Iniciativas solo LLM:** eliminado el fallback de plantillas; N1 + mensaje van al modelo local (mismo que el chat).
- Generación con reintentos de endpoint (LM Studio / Ollama); si falla, reprograma sin texto genérico.

## 0.12.0-beta rev.hu

- **Iniciativas:** restaurado `@core/conversation/initiative` (módulo que faltaba y rompía el flujo).
- Gate de silencio más tolerante; fallback de plantilla si el LLM local no responde; cadena doc no bloquea >3 min.

## 0.12.0-beta rev.ht

- **Episodios fechados (E3):** módulo `memory-episodes` + archivo + migración one-shot desde facts/personas.
- **Respaldo:** snapshot en localStorage antes de migrar; no borra ni reescribe userMemory.
- **Recuperación:** al mencionar nombre/tema se inyectan episodios datados; captura en vivo de personajes de libro.

## 0.12.0-beta rev.hs

- **Build:** `postReplyFinalize` sin await en función sync; iniciativas no reasignan `const s`.
- **Memoria de personas:** extrae personajes de libro (p. ej. Ivanna); si el nombre aparece en el turno, se inyecta «ya conocidas» para no fingir amnesia.

## 0.12.0-beta rev.hr

- **Guardarropa:** no auto-guarda fotos del chat. Chips solo si la foto parece del personaje o el LLM marca `[WARDROBE:offer]`.
- **Terceros / libro:** «ella es Ivanna», del libro, OC → `[WARDROBE:skip]`, sin chips.

## 0.12.0-beta rev.hq

- **Apariencia usuario:** ya no se guarda RP erótico como ficha física; extracción más estricta; ficha manual no se pisa con basura.
- **Visión:** cara+cuerpo juntas (no solo la full); «mis fotos» dispara visión; pide descripción detallada de ambas.

## 0.12.0-beta rev.hp

- **Visión del usuario:** si pregunta por su físico/foto, se adjuntan hasta 2 refs de su galería (no en cada turno).
- **Opinión + contraste:** el modelo puede opinar del físico; con ficha+foto marca `[IDENTIDAD_VISUAL: True|False]`.

## 0.12.0-beta rev.ho

- **Identidad visual:** borrar la descripción ya no la resucita desde disco (`visualCleared`).
- **Memoria:** `appearanceNotes` del usuario entra en el prompt selectivo; clear explícito no concatena basura.
- **Docs:** `docs/MEMORY-LAYERS.md` inventario de memorias visibles y ocultas.

## 0.12.0-beta rev.hn

- **DNA tags:** ya no se pierde el color de pelo al matchear la palabra «hair» dentro de «brown hair»; color se escanea en el texto completo.

## 0.12.0-beta rev.hm

- **Identity prompt:** strip de rivales ya no borra el color/estilo bloqueado del DNA; assert final reinyecta brown/straight y elimina blonde/curly residuales.

## 0.12.0-beta rev.hl

- **Continuar escribiendo:** `…` / `...` al final ya no se tratan como frase completa (el botón vuelve a salir cuando el texto se corta).
- **craft-image-prompt:** import de `assertIdentityPromptConsistency` (tests merge/DNA).

## 0.12.0-beta rev.hk

- **Identidad canónica:** una sola cara FaceID (`facePrimary`); outfit/escena no anclan rostro; peso secundario más bajo.
- **Prompt final:** `assertIdentityPromptConsistency` elimina pelo contradictorio vs DNA antes de Forge.
- **Fail-closed:** referencia facial ilegible aborta autorretrato (no sigue con path muerto).

## 0.12.0-beta rev.hj

- **I2 batch rank:** el lote de candidatos FaceID ya no se arma como [3,2,3] (omitía el 1.º y duplicaba el 3.º); ahora es [1,2,3] para ArcFace.

## 0.12.0-beta rev.hi

- **MAP barra:** ya no se pega el MAP de lectura progresiva en chat normal; solo ingesta real; se puede ocultar.
- **Clima:** refresco automático si el cache tiene >45 min (iniciativa de outfit + preguntas de clima).
- **Cercanía:** chip «Ternura» (cariño sin escena explícita); matices open vs scene_active.

## 0.12.0-beta rev.hh

- **Continuar lectura:** no se queda pegado en chat íntimo. El progreso se conserva (`uiSuspended`); el botón solo vuelve con lectura explícita o «Continuar lectura». Ya no se reinyecta el libro solo porque el historial aún tiene el adjunto.

## 0.12.0-beta rev.hg

- **Lectura vs chat:** mencionar «el libro» en charla íntima ya no arma lectura progresiva ni auto-cadena de capítulos. Auto-continue solo con turno de lectura explícito (`armed`).
- **Continuar escribiendo:** solo si el *final* del texto parece cortado (no por `finishReason=length` ni por puntos suspensivos a mitad).

## 0.12.0-beta rev.hf

- **Continuaciones (unificado):** lectura de doc — complete/pending una sola regla, poda + evento UI para ocultar «Continuar lectura»; mensaje — `meta.limited` ya no se hereda del turno anterior; el botón solo usa detector modular (sin regex sueltos que lo dejaban siempre visible).

## 0.12.0-beta rev.he

- **Biblioteca:** panel propio (búsqueda, filtros, vista previa, carpetas) en lugar de lista amontonada en el sidebar. Módulos `features/library/*` sin hinchar Sidebar.

## 0.12.0-beta rev.hd

- **Lectura de documentos:** huella de contenido (detecta versión nueva aunque el tamaño coincida) + aviso al LLM; al terminar se poda el estado y se cierra «Continuar lectura» / auto-cadena.

## 0.12.0-beta rev.hc

- **hb DNA pelo:** no confundir «guantes negros» ni «sin rizos» con black/curly; prioriza sección Cabello + castaño/liso.
- **hc Continuar:** no abortar por plan_leak en fragmento corto; onDone no descarta continuación; umbral de recuperación más bajo.

## 0.12.0-beta rev.ha

- **Guardarropa multi-foto:** al adjuntar varias imágenes en un mensaje, se guardan **todas** (hasta 4) en la galería; el chip de principal sigue usando la mejor candidata (face/safe).

## 0.12.0-beta rev.gz

- **Chips de escena:** listener de `kawaii:scene-intent` → turno real del usuario (Seguir cerca / Bajar ritmo / Descansar). Módulo `sceneIntent.ts`.
- **Continuar / send:** desbloquea `inFlight` si no hay burbuja en streaming.
- **Iniciativa:** sin regresión de API; hace falta el toggle en Personalidad.

## 0.12.0-beta rev.gy

- **Identidad:** DNA oficial + FaceID; busy stale 12 min; ancla iniciativa tras imagen.

## 0.12.0-beta rev.gx

- **FaceID + craft:** strip de inventos LLM rivales al DNA.

## 0.12.0-beta rev.gw

- **Identidad imagen:** strip de rasgos rivales LLM vs DNA; `reconcileIdentityTags`; negativos rivales.

## 0.12.0-beta rev.gv

- **Continuar modular:** API única en `@core/chat/stitch-continuation`.

## 0.12.0-beta rev.gu

- **Continuar (regresión):** fragmento = stream `acc`; stitch obligatorio; `continuedOk` en meta.

## 0.12.0-beta rev.gt

- **Continuar cosido:** fragmento unido al texto previo; sin toast «Nueva respuesta» al continuar.

## 0.12.0-beta rev.gs

- **Build fix:** `looksIncompleteAssistantText` import estático en `runChatOrchestrationTurn` (el `await import` dentro de `onDone` no-async rompía Vite/esbuild).

## 0.12.0-beta rev.gr

- **Continuar / limited:** el `updateMessage` post-finalize **ya no borra** `meta.limited`; re-detecta comillas/`…` incompletas; auto-continuar **await** (no setTimeout frágil) con `inFlight` liberado; continuación fuerza `localMaxTokens ≥ 2048`.

## 0.12.0-beta rev.gq

- **I3 reacción en personaje tras imagen:** tras Forge, micro-turno LLM (LMS→Ollama) escribe 1–3 frases cálidas; fallback al texto corto si timeout/falla. Meta `imageReactionSource: llm|fallback`. Avisos FaceID solo como nota técnica.

## 0.12.0-beta rev.gp

- **Corte mid-frase / continuar:** detecta comillas `"` abiertas y `...`/`…` tras cláusula incompleta (caso Gemma «ser "la más linda…»); `meta.limited` + **auto-continuar** también si el provider mande `finish_reason=stop`.

## 0.12.0-beta rev.go

- **I1 LLM craft de prompt SD:** antes de Forge, el modelo local (LM Studio OpenAI-compat → Ollama) genera `positive`/`negative`/framing/style en JSON; el host **bloquea identidad** (DNA + negatives FaceID) y hace fallback al compose por reglas si timeout/parse falla. Meta `imagePromptCraft: llm|heuristic`.

## 0.12.0-beta rev.gn

- **R3 prevención de switches y contexto:** sticky de residente solo cede ante hueco duro (visión/código) o gpt-oss refusal-prone; Auto **no** aterriza en gpt-oss stock si hay Gemma/companion; host bloquea lifecycle hacia gpt-oss.
- **Contexto largo:** `planContext` reduce ventana cuando tight; local refresca resumen **heurístico** siempre que el hilo sea largo/apretado (sin segundo LLM).

## 0.12.0-beta rev.gm

- **Modelo real en UI:** tras `ensureSingleLocalModel`, el stream emite el id resuelto; la barra/ruta muestra el modelo **efectivo** (no el plan de Auto).
- **Anti gpt-oss en cercanía:** score fuerte negativo a `gpt-oss` stock (sin abliterated/heretic); `resolveIntimateModelId` prefiere Gemma 4 / companion; sticky **no** se clava en gpt-oss; LMS puede abandonar residente refusal-prone hacia Gemma.

## 0.12.0-beta rev.gl

- **R0–R2 Stream degeneration guard:** detector de bucles (`////`, n-gramas) y fugas de plan/instrucciones en inglés; abort mid-stream; no persiste basura en la burbuja; **1 auto-reintento** en el mismo turno (sin cambiar de modelo); 2.º fallo → mensaje corto + Regenerar.
- **stripWhileStreaming / CoT:** patrones tipo «Ask what did you do / Show curiosity / Ok produce response» y import de `cutAtSecondRestart` corregido.

## 0.12.0-beta rev.gk

- **Auto sin thrash de VRAM:** si LMS/Ollama ya tienen un modelo chat residente, Auto **no** lo descarga para ir a uncensored/gpt-oss por score de intimidad; solo cambia ante hueco duro (visión sin VLM, etc.). Scores intimacy/uncensored suavizados; Gemma 4 A4B ya no se penaliza como denso 24B+; `+35` al modelo actual en el pick.

## 0.12.0-beta rev.gj

- **Un solo modelo en VRAM (S1):** el request de chat/stream usa el id del residente real (evita JIT de un segundo modelo en LMS); `ensureSingleLocalModel` devuelve el id resuelto; switch LMS espera tras unload; iniciativas pasan por `ensureLmStudioSingleResident` / Ollama y se pegan al residente.

## 0.12.0-beta rev.gi

- **Continuar escribiendo (coherencia):** misma burbuja + `streamPrefix`; el historial reinyecta el texto previo; prompt exige cerrar frase incompleta; stitch evita uniones rotas y capitaliza tras `.?!`.
- **Versionado:** `src/shared/version.ts` alineado a `0.12.0-beta` (antes quedaba en 0.10.10); STATUS/VERSIONING sincronizados.

## 0.12.0-beta rev.gh

- **Continuar escribiendo:** continuación cosida a la misma burbuja (`stitchContinuation`), cola más larga y sin cortar en mitad de palabra; instrucción app oculta tras el merge.

## 0.12.0-beta rev.gg

- **S1b:** Auto no elige moondream/llava para chat; si el residente es VLM (p. ej. Gemma 4) no cambia a auxiliar de visión.
- **S6:** capa tiempo/clima solo cuando el mensaje lo pide (menos prefill).
- **Imagen:** `composeImagePrompt` en main recibe `visualDescription` / nombre; payload desde chat e ImageGen; menos pérdida de identidad en Forge.

## 0.12.0-beta rev.gf

- **Chat:** arrastrar y soltar imágenes/documentos sobre el hilo o el área de escritura (mismo pipeline que los botones; evento `kawaii:attach-files`).

## 0.12.0-beta rev.ge

- **S3** Memoria: `looksLikeMemoryNoisePhrase` + sanitize de likes/habits/favorites; menos basura RP en listas.
- **S4–S5** Chip cercanía: `scenePhase` + `lastIntimateSceneAt` sticky alineados con `resolveLiveIntimatePhase`; labels menos confusos.

## 0.12.0-beta rev.gd (docs)

- Docs: `CAPABILITIES-0.12.md`, `STATUS.md`; ROADMAP alineado post X0–X9.

## 0.12.0-beta rev.gd

- **X9** `idle-review` + `idleReviewRuntime`: revisión en idle (harvest / consistency), nunca dentro del orquestador de turno.
- Gate por stream/chat busy; ancla a actividad y fin de stream.

## 0.12.0-beta rev.gc

- **X7** `turn-initiative-hooks`: timer de iniciativa anclado a fin de stream (evento `kawaii:assistant-stream-done`).
- **X8** `turn-intimacy-inject`: fase/memoria/etapa íntima solo si `inject.intimacyBlock`; `skipIntimatePhaseSystem` evita duplicar en chatOrchestrator.

## 0.12.0-beta rev.gb

- **X6** `turn-file-nl.ts`: NL de archivos → protocolo APP_ACTION + tools allowlist; library/harness cuando `task=files`.
- FILE_INTENT ampliado (abre carpeta, clasifica, limpia biblioteca…).
- `turnNeedsHostTools` incluye task files / inject.library.

## 0.12.0-beta rev.ga

- **X5** `turn-agent-tools.ts`: post-reply agent/tools fuera del orquestador; gate `needsTools` (DecisionPacket + regex).
- Chat puro: strip markup sin pipeline de host tools ni «Revisando en la app…».

## 0.12.0-beta rev.fz

- **X4** `turn-route-and-model.ts`: auto-route extraído; turnos de documento = single-resident (sin segundo load).
- Orquestador ~1463 → ~1426 líneas.

## 0.12.0-beta rev.fy

- **X2** `turn-document-path.ts` — lectura progresiva / DOC_READ fuera del orquestador.
- **X3** `turn-stream-helpers.ts` — continue APP + split visible/thinking (sin await en onDone).
- **D3** tests packet/layers/stream/doc-path.
- Orquestador ~1787 → ~1460 líneas.

## 0.12.0-beta rev.fx

- **X0** inventario orquestador en `ORCHESTRATOR-DEFLATE-PLAN.md`.
- **X1** `turn-system-layers.ts`: tiempo + harness min/full + library gated por DecisionPacket; orquestador −~100 líneas.

## 0.12.0-beta rev.fw (docs)

- Plan `docs/ORCHESTRATOR-DEFLATE-PLAN.md`: extracción gradual del orquestador (X0–X9) bajo prioridad estabilidad → Jarvis → companion.

## 0.12.0-beta rev.fv

- **D0/D1 DecisionPacket** (`src/core/agent/decision-packet.ts`): capa pura de señales (task, inject, modelHint, reason); reutiliza `classifyChatTask`.
- Orquestador: log `[decision]`, harness completo solo si packet/tools, biblioteca solo si `inject.library`.
- Tests unitarios `decision-packet.test.ts`.

## 0.12.0-beta rev.fu (docs)

- Plan general: `docs/DECISION-LAYER-AND-JARVIS-COMPANION.md` — DecisionPacket, prioridad estabilidad → Jarvis → companion, reutiliza classify/intimacy/tools/plugins.
- Actualizados `MISSION.md`, `JARVIS-AGENT.md`, `ROADMAP.md`.

## 0.12.0-beta rev.ft

- **Chip cercanía:** import estático de `resolveLiveIntimatePhase` (evita fallback idle); ventana de 16 msgs; sticky `lastIntimateSceneAt` se refresca en cada turno en escena.
- Detección soft de escena ampliada (éxtasis, clavícula, jadeo, vestido, etc.).
- **G0:** `npm run gate:g0` = typecheck-gate + vitest path-boundary + intimacy chip + assistant-memory.
- **G1:** tests `src/main/path-boundary.test.ts` (raíz, sibling prefix, deny outside).

## 0.12.0-beta rev.fs

- **Memoria anti-ruido RP:** apodos y gustos rechazan direcciones de escena (`mientras…`, `*…*`, verbos de acción, «tuya», frases largas).
- `sanitizeAssistantMemoryLists` al fusionar: limpia listas ya contaminadas.
- `filterSalientNames` descarta el mismo ruido.

## 0.12.0-beta rev.fr (fix)

- **Continuar escribiendo:** el placeholder `(Acción de la aplicación en curso.)` hacía que el modelo «pausara» la escena. Ahora la instrucción de sistema exige continuidad (misma voz/escena) y el texto de usuario pide continuar sin reiniciar.

## 0.12.0-beta rev.fr

- **Notificaciones → app:** `focusMainWindow` unificado (show, skipTaskbar, alwaysOnTop flash, `app:open-chat`); agenda y `app:notify` lo usan.
- Icono en toasts de agenda; log de click en consola main.
- **G1 tickets de mutación:** `files:issueMutationTicket` + `mutatePath` exige ticket (no basta `confirm:true` del renderer).
- Tools copy/move/rename/delete: aprobación UI → ticket → mutar.

## 0.12.0-beta rev.fq

- **Carpetas falsas:** el atajo «dónde…» ya no se dispara por RP (`dónde` + `ver`); exige intención de archivos/música/imagen/carpeta de la app.
- **Agenda durable (P2 parcial):** snapshot + delivered en `userData/backups/agenda-snapshot-v1.json`; se recarga al arrancar el scheduler.
- **P3 docs:** README apunta a 0.12.0-beta + plan de estabilización.
- (prev) G1/P0 `path-boundary` + memory-write log.

## 0.12.0-beta rev.fp

- **Memory write log:** cada persistencia emite `[memory-write]` (side, reason, fields, samples, persistOk).
- Tests: `getMemoryWriteLog` / `memoryWriteLogHasSample` / `clearMemoryWriteLog`.
- Disco: `userData/backups/memory-write.log` (IPC `memory:appendWriteLog`).

## 0.12.0-beta rev.fo

- **Memoria usuario:** cada turno fusiona likes/favoritos/hechos del mensaje del usuario (café, gustos, etc.); extractor de bebidas reforzado.
- **A2+:** `trustedFileRoots` en settings; mutaciones/lectura respetan userData + carpetas de confianza.
- **A4:** `read_text_file`, `propose_file_edit` (diff unificado), `apply_file_edit` con confirm/dryRun + audit.

## 0.12.0-beta rev.fn

- **A2:** `copy_file` / `move_file` / `rename_file` / `delete_file` (papelera SO) solo bajo userData; dryRun o confirm + aprobación UI; audit `backups/file-audit.log`.
- **A1+:** `describe_file` intenta visión (LMS/Ollama VLM) en imágenes; fallback a meta.
- IPC: `files:mutatePath`, `files:readDataUrl`.

## 0.12.0-beta rev.fm

- **A1 agente:** inventario unificado (uploads, adjuntos, wardrobe, context, images, backups).
- Tools host: `describe_file`, `classify_file` (+ IPC `files:describePath` / `files:classifyPath`).
- **Delta docs:** `sourceFingerprint` size:mtime + detección de cambio al re-adjuntar.
- Catalog / capabilities / humanize actualizados.

## 0.12.0-beta rev.fl

- **Client disconnected / mid-stream cut:** watchdog de UI a 5 min ya no aborta ni borra `isStreaming`; solo desbloquea input.
- Stream LMS: timeout por **inactividad de bytes** (10 min) + techo 40 min (antes wall-clock fijo).
- `armLoading` local ≥20 min; backend local timeout 30 min.
- Respuesta parcial tras abort se conserva (no se tira el texto ya generado).

## 0.12.0-beta rev.fk

- **Causa raíz prefill lento:** `enable_thinking: true` por defecto + ~10k tok (12 system + historial RP).
- Thinking **apagado** en local salvo `thinkMode=on`.
- System prompts **fusionados** a 1 bloque y tope ~5k chars; historial 6×~600 chars.
- `max_tokens` local más bajo; barra doc oculta en «listo».

## 0.12.0-beta rev.fj

- **Prompt local 26B:** presupuesto reducido (no 56k/32k system) — menos tokens, menos tiempo de prefill.
- Descripción visual en chat recortada (~900 caracteres).
- Barra de lectura del libro se oculta a los 12s en estado «listo».
- Meta UI: se elimina la etiqueta falsa «documento» del reason.

## 0.12.0-beta rev.fi

- **Contexto liviano:** HARNESS completo (tools + inventario) solo si pides diagnóstico/herramientas; el chat diario usa un hint mínimo.
- **Etiqueta «documento»:** solo cuando hay bloque real DOCUMENTOS_ADJUNTOS / MODO_DOCUMENTO en el turno.
- **LMS:** cola serial de chat local — evita 3 «PROCESSING PROMPT» a la vez en la misma GPU.

## 0.12.0-beta rev.fh

- **Contexto docs:** no inyectar MEMORIA_DOCUMENTO / DOC_INDEX / hechos DOC_READ en cada turno de charla.
- Solo cuando el mensaje pide lectura, capítulo, opinión del libro o «continuar lectura».
- Routing deja de marcar «documento» por basura residual en el system prompt.

## 0.12.0-beta rev.fg

- **Harness vs usuario:** mensajes `[APP]` / `app-doc-continue` van como *system*, no como texto del usuario.
- **Iniciativas:** el timer arranca al terminar el streaming del asistente (no al enviar el usuario).
- **Ingesta docs REDUCE/seed:** en cola hasta que el chat deje de generar.

## 0.12.0-beta rev.ff

- **Encuadre avatar:** modo Auto (prioriza cara) y Manual (sliders H/V) en Guardarropa.
- Chat bubble usa `object-position` según focus; preview circular en ajustes.

## 0.12.0-beta rev.fe

- **Doc ingest UI:** no se queda en REDUCE 75% si el libro ya terminó; pasa a listo con resumen heurístico.
- **REDUCE/seed LLM:** timeout 90s; si el modelo está ocupado en el chat, no bloquea la barra 15+ min.
- Barra: auto-cierre a «listo» tras 3 min atascada.

## 0.12.0-beta rev.fd

- **Tray:** minimizar/cerrar ventana → bandeja; menú Mostrar / Salir (agenda sigue en main).
- **Notificaciones:** click enfoca app + `convId` opcional → chat activo.
- **Tools agente:** `list_library`, `show_in_folder`, `open_external_url` (solo lectura / http).
- Catálogo host + capabilities actualizados.

## 0.12.0-beta rev.fc

- **ETL de documentos (local):** Extract → MAP → REDUCE → seed LLM 1× → Load (`document-ingest-etl`).
- **Índice canónico** `canonicalIndex` + bloque `[DOC_INDEX]` en lecturas posteriores (sin re-meter el libro).
- **UI** `DocIngestStatusBar`: fase, % y detalle de ingesta.
- Tester: `doc-ingest-etl`.

## 0.12.0-beta rev.fb

- **Map-reduce documentos (formal):** REDUCE con dedupe de líneas; hint `[MAP-REDUCE LECTURA]` en progreso.
- Refine LLM: prompt REDUCE + memorias por capítulo; umbral más bajo; tope de resumen ampliado.
- Tester: check `doc-map-reduce-hint`.

## 0.12.0-beta rev.fa

- Tester: I4 acepta `filePath` / `kawaii-file:` (no exige dataUrl en memoria).
- MD normalize: checks puros sin importar Vitest en el renderer.

## 0.12.0-beta rev.ez

- Clasificación: heurística más rica + `parseClassificationHintsFromText`; Reclasificar en galería sin duplicar.
- Intimidad UI: detección de escena más sensible al tono romántico; sticky `scene_active` alineado con el prompt.
- Markdown: `normalizeMarkdownForBubble` equilibra `*`/`_` antes de ReactMarkdown.

## 0.12.0-beta rev.ey

- Regresión imagen: busy con `since`; desbloqueo automático si >8 min o sin controllers.
- Tester: APIs `backupExportFull` / `Import` / `OpenBackupsDir`.
- Tests: dedupe wardrobe-approve + manifest full-backup.

## 0.12.0-beta rev.ex

- **B1 Respaldo completo:** carpeta portable `kawaii-full-…` con settings, character, chats, memory, primary y `wardrobe/`.
- UI: Respaldo completo / Importar completo / Carpeta backups (sidebar).
- Import merge: identidad + memorias + fotos; chats por id (más mensajes gana).

## 0.12.0-beta rev.ew

- Iniciativas: si N1 ya escribió el mensaje, **no** se lanza un segundo job a LMS.
- Deseos de guardarropa más raros (4%, cooldown 36h, persistido); no monopolizan otras iniciativas.
- Guardarropa: al aprobar, **merge** si es la misma imagen (path/fingerprint); tope suave por rol.

## 0.12.0-beta rev.ev

- **Foto principal al reiniciar:** ya no cae al primer ítem de la galería al strippear dataUrls.
- Puntero durable `kawaii-chat-primary-v1` (ruta en localStorage) + restore en hydrate.
- pickRicher / thinCharacter conservan path de principal.

## 0.12.0-beta rev.eu

- Oferta guardarropa con **filePath** (mensajes sin dataUrl al regenerar).
- postReply recupera imagen del último mensaje de usuario si no hay pending.
- Continuar escribiendo reenvía adjuntos de imagen del turno.

## 0.12.0-beta rev.et

- Oferta guardarropa **no se consume** al finalizar el primer mensaje: sobrevive «Continuar escribiendo».
- Se limpia solo al aceptar/descartar chips (o tras 1h).

## 0.12.0-beta rev.es

- **Foto principal:** al aceptarla desde el chat se guarda en disco y `visualImageUrl` queda como **ruta**, no solo dataUrl (sobrevive reinicio).
- Sync a characterStore + gallery filePath.

## 0.12.0-beta rev.er

- Avatar en burbuja ~1.7× más grande; resuelve `kawaii-media` si la principal está en disco.
- Si había un WARDROBE_WISH de iniciativa y el usuario manda foto, el sistema lo recuerda al modelo.
- Al guardar en guardarropa se marca el deseo como cumplido en memoria.

## 0.12.0-beta rev.eq

- **C5:** Foto adjunta → clasificar (kind/tags) + sistema ver/opinar/pedir permiso.
- Oferta guardarropa no exige solo frases de regalo; basta imagen relevante.
- Chips de confirmación muestran clase/tags; al guardar se aplican al ítem.

## 0.12.0-beta rev.ep

- **Personalidad / estilo:** dejan de perderse al rehidratar (pickRicher ya no pisa texto con el score visual).
- Escritura dual settings + characterStore; flush al cerrar Ajustes.
- Disco `userData/identity/character-visual.json` incluye personality, style, tagline, rol.

## 0.12.0-beta rev.eo

- **Iniciativa:** N1 acepta texto libre del modelo como mensaje; solo SILENCIO explícito cancela.
- Busy de chat caduca a los 3 min (no bloquea iniciativas eternamente).
- Propuesta de cercanía íntima algo más frecuente si hay opt-in adulto.

## 0.12.0-beta rev.en

- **Cancelar imagen en chat** llama `image:cancel` + `forceUnlock` + interrupt Forge.
- Reintento automático si llega `IMAGE_BUSY` tras cancelación residual.
- Busy “fantasma” (sin controllers) se limpia al pedir una nueva gen.

## 0.12.0-beta rev.em

- Tests anti-falso-positivo imagen (piropos).
- `npm run audit:wiring` cableado crítico.

## 0.12.0-beta rev.el

- **Guardarropa:** al abrir el panel, elimina entradas fantasma (archivo ya no está en disco).
- Reasigna Principal / FaceID si apuntaban a un archivo borrado.
- Sincroniza con los PNG reales en `userData/wardrobe`.

## 0.12.0-beta rev.ej

- **Guardarropa:** miniaturas vía `kawaii-media://wardrobe/<archivo>` (protocolo Electron, sin base64).
- CSP `img-src` incluye `kawaii-media:`.
- Avatar principal usa el mismo protocolo.

## 0.12.0-beta rev.ei

- **No gen de imagen por piropos:** "tu cabello/piel… hermosa" ya no fuerza revisión de imagen.
- Solo cuentan imágenes *generadas* por el asistente como “previas”, no adjuntos del usuario.
- **Cancelar imagen** libera el flag busy aunque Forge ignore AbortSignal.

## 0.12.0-beta rev.eh

- **Guardarropa:** carga robusta de rutas (kawaii-file/file://, separadores, basename).
- Reconciliación con `files:listWardrobe` (disco = fuente de verdad).
- IPC `files:toDataUrl` normaliza rutas antes de leer.

## 0.12.0-beta rev.eg

- **Guardarropa:** dedupe por `filePath`; ya no escribe `kawaii-file:` en `dataUrl` (CSP).
- Limpieza one-shot de duplicados al abrir el panel.
- CSP `unsafe-eval`: esperado en **dev** (Vite HMR); en empaquetado el aviso de Electron desaparece.

## 0.12.0-beta rev.ef

- **Guardarropa UI:** miniatura vía IPC → `data:` (CSP bloquea `file://` y `kawaii-file:`).
- Avatar de personalidad resuelve path en disco igual.

## 0.12.0-beta rev.ee

- **Autodescripción:** prompt que exige párrafo real (no checklist); rechaza eco de instrucciones; LMS con `enable_thinking:false` + imagen comprimida.
- Tras regenerar: sincroniza textarea, characterStore y ficha en disco.
- Estimaciones de complexión/proporciones si el cuerpo se ve (claras como aproximadas).

## 0.12.0-beta rev.ed

- **Guardarropa:** borrar quita de settings **y** borra el archivo en disco (no reaparece al reiniciar); ya no asigna otra foto como principal al borrar.
- **Hydrate:** no fuerza `visualImageUrl` al primer item de la galería.
- **Fase íntima:** si no hay señales recientes ni ventana sticky, `scene_active`/`aftercare` pasan a `open`/`idle` (UI y system prompt alineados).

## 0.12.0-beta rev.ec

- **Foto de personaje:** si el usuario comparte «nueva foto de ti», el modelo pide guardarropa y/o principal; chips **Guardarropa / Foto principal / Ambas / No**.
- Oferta en meta del mensaje (confirmación explícita; no auto-guarda).

## 0.12.0-beta rev.eb

- **CSP:** `compressDataUrlForVision` ya no usa `fetch(data:image…)` (bloqueado por connect-src); comprime con `Image` + canvas.
- Evita fallos de visión / respuestas vacías al adjuntar fotos en dev.

## 0.12.0-beta rev.ea

- **Adjuntos seguros:** classify image/doc/audio/video; toast si imagen falla o es >12MB; docs de tipo desconocido avisan.
- Turno con audio/vídeo: hint de sistema honesto (sin inventar contenido, sin crash).
- Compresión de imagen al elegir archivo (menos cuota / errores LMS).

## 0.12.0-beta rev.dz

- **Desalojo de contexto:** turnos de foto/charla no inyectan el libro completo; solo `[MEMORIA_DOCUMENTO]` (progreso + resumen).
- Texto completo del doc solo en `doc_active` (adjunto fresco, continuar, seek, pregunta al libro).
- Pack: quita bloques pesados de lectura y `image_url` de turnos anteriores del historial.

## 0.12.0-beta rev.dy

- **Visión + Gemma/LMS:** comprime fotos grandes antes de enviar; `enable_thinking=false` en turnos multimodales (evita content vacío).
- Si solo llega reasoning, se promociona texto legible a la burbuja con más agresividad.

## 0.12.0-beta rev.dx

- **Visión real:** las fotos del chat se envían al modelo como `image_url` (LM Studio) / `images[]` (Ollama), no solo un hint de texto.
- Auto-route `vision` solo si el adjunto es imagen (no documentos).
- Hint VISION: priorizar lo que se **ve** en la foto frente a la ficha canónica.

## 0.12.0-beta rev.dw

- **S5:** chips de escena junto a Cercanía — Seguir cerca / Bajar ritmo / Descansar (mensaje natural del usuario).
- **S6:** bloque `[CONTEXTO_TEMPORAL]` en cada turno + hora breve en decisión de iniciativa; clima si hay snapshot fresco.
- **N3:** horario silencioso configurable + máx. iniciativas/día en Persona; cableado a `shouldSendInitiative`.

## 0.12.0-beta rev.dv

- **Reparación de extractos a medias:** `ensureDocExtract` busca el `.docx`/`.pdf` original en `user-uploads`, `app-context` y adjuntos por nombre (fuzzy) y reescribe el `.extract.txt` completo.
- Hidratar en cada lectura/continuar fuerza esa reparación y lee el extracto completo de disco.
- Si no hay original: mensaje claro pidiendo re-adjuntar el libro.

## 0.12.0-beta rev.du

- **Extracción completa a disco** (`doc_read.py --out`): sin tope 500k/2M en el archivo `.extract.txt`.
- Partes automáticas si el texto supera 1.5M (`*.extract.partNNN.txt` + manifest).
- **`files:ensureDocExtract`**: al continuar lectura, re-extrae el `.docx`/`.pdf` original, compara longitudes y repara extractos a medias (p. ej. cortados en cap. 10).
- Hidratar adjuntos siempre prefiere el extracto más largo en disco.

## 0.12.0-beta rev.dt

- **Causa raíz Cap. 10:** extracción Office limitada a 500k caracteres → subida a **2M**.
- Cursor `streamOffset` con avance mínimo garantizado; progreso explícito en el prompt (chars + %).
- Hidratar de disco si el extracto es &lt;600k (recoger extractos nuevos más largos).
- Cierre automático al ≥98% del texto disponible.

## 0.12.0-beta rev.ds

- **Lectura progresiva:** cursor absoluto `streamOffset` dentro de capítulos largos (evita repetir siempre el inicio del Cap. 10).
- Cada «Continuar lectura» avanza caracteres/tramo; el botón desaparece al llegar al final del archivo.
- Soft-match de estado por nombre de archivo si cambió el tamaño del extracto.

## 0.12.0-beta rev.dr

- **LMS un solo modelo:** `resolveLmStudioChatModelId` conserva el residente en VRAM; evita cargar el de settings y expulsarlo después.
- Chat/stream OpenAI-compat reescribe `request.model` al id resuelto y re-verifica dual-load tras switch.
- Iniciativas usan el residente LMS + `ensureLmStudioSingleResident` (no segundo modelo).

## 0.12.0-beta rev.dq

- **Lecturas pendientes al arranque:** detecta progressive a medias o ingesta «leer y recordar» incompleta; aviso en boot + detalle del paso Chats.
- `listPendingDocReadings` / `summarizePendingDocReadings` para pre-update y diagnóstico.

## 0.12.0-beta rev.dp

- **Leer y recordar:** documentos grandes se indexan offline (mapa de tramos + resumen), una respuesta global; preguntas por capítulo/pasaje re-leen el extracto y enriquecen memoria.
- Progressive por turnos se mantiene para docs pequeños o si el usuario pide «continuar lectura».
- UI: sin botón Continuar lectura cuando la ingesta está completa.

## 0.12.0-beta rev.do

- **Thinking UI:** al finalizar el turno se fusiona reasoning del stream + CoT extraído del content en `meta.thinking` (panel «Pensó»); si no hay razonamiento, no se muestra.
- **S1** entrada íntima limpia por invitación del usuario (`s1_invite`).
- **S4** prompts de oferta verbal natural (sin «modo escena» ni menús).
- Providers LMS: también leen `reasoning` / `thinking` además de `reasoning_content`.

## 0.12.0-beta (dev)

- **N1 iniciativas:** decisión transparente SILENCIO/MENSAJE; sin plantilla genérica si hay modelo local.
- Lectura de documentos: no atascar en último capítulo; visitas por tramo.
- Markdown de burbuja: no romper `**negrita**`.
- Memoria asistente: filtros anti-basura + episodios.

## 0.11.1-beta rev.bx — Resumen heurístico + ficha EN detect

- heuristicConversationSummary: roll gratis en hilos largos locales (sin LLM extra)
- Orchestrator actualiza rolling summary cuando se omite summarize modelo
- looksEnglishVisualDescription helper
- characterStore sin dataUrl en LS (rev.bw)
- Test P0 summary-heuristic-roll

## 0.11.1-beta rev.bv — Ollama single-resident + stream UI + ficha clean

- ensureOllamaSingleResident: libera otros modelos/visión antes de cada turno Ollama
- Stream UI: paint ~24ms; onDone pone isStreaming=false al volcar buffer
- Boot: limpia y persiste visualDescription sin !!!
- Test P0 ensureOllamaSingleResident exportado

## 0.11.1-beta rev.bu — Rendimiento / ficha / catálogo

- isWeakVisualDescription: evalúa tras sanitize (!!! ya no tumba ficha con rasgos)
- LMS single-resident: descarga moondream/visión al usar LLM de chat
- Catalog HTTP 404 silenciado (builtin/cache offline)
- Antes: Regenerar texto (bt), cuota LS (bs)

## 0.11.1-beta rev.br — Cuota localStorage chats (anti pantalla en blanco)

- Persistencia chats: tiers de emergencia (12→5→activo→skeleton) si QuotaExceeded
- Menos peso en LS (msgs/convs/imágenes/docs)
- Spill a disco siempre al fallar setItem
- Boot: hard timeout 25s para no quedarse en splash vacío


## 0.11.1-beta rev.bq — C4 iniciativa visual contextual (anti-spam)

- Gate qué/por qué/modo (coherente | espontáneo) antes de proponer foto
- Solo full_look / portrait (no prenda/escena sola como primary)
- Hora del día en scorer; clima opcional si hay dato en settings (no inventa)
- Cooldown 48h; rechazo → lastWardrobeRejectAt; modo pro y escena íntima bloquean
- Mensajes con variantes naturales; wish de guardarropa más raro
- Tests + check P0 System Report wardrobe-c4-contextual

## 0.11.1-beta rev.bp — Guardarropa C0–C3 (clasificar + regalo)

- C0: límites upload (JPEG/PNG/WebP, 12MB) + schema WardrobeKind
- C1: classify heurístico + parse JSON VLM + needsUserKindConfirm
- C2: secciones en galería (filtros UI) + tags kind:* al subir
- C3: intent regalo en chat + system nudge; approve no pone primary si es prenda/escena/accesorio
- Tests: wardrobe-classify.test.ts + check P0 en System Report
- max wardrobe items 48 (approve)


## 0.11.1-beta rev.bo — Stream al día con LMS + descripción manual estable

- Stream UI: pinta en lotes (~48ms) y hace flush al terminar (LMS ya no "sigue escribiendo" en la app)
- Descripción física: la edición manual gana siempre; no revive la ficha antigua con !!! en inglés
- settings + identity store alineados al guardar visualDescription

## 0.11.1-beta rev.bn — Autodescripción detallada con LMS/Ollama vision (sin abliterated)

- LMS sigue en el flujo de visión: elige VLM usable ya cargado (nunca abliterated/uncensored)
- Prompt de descripción más denso (5–10 frases: cabello, rostro, piel, silueta, ropa)
- Ollama prioriza qwen-vl / llava / moondream no-abliterated
- No fuerza un segundo load si LMS ya tiene otro modelo residente
- Sigue permitiendo editar a mano (tallas/medidas) sin descartar el auto

## 0.11.1-beta rev.bm — Descripción sin basura + un solo modelo LMS

- Rechaza textos meta (Task/Analyze/Source Text) al regenerar descripción
- Polish NO usa abliterated/26B ni fuerza carga en LMS (solo Ollama ligero o skip)
- Si el id pedido no está en catálogo LMS, conserva el modelo ya cargado (no dual-load)
- No guarda descripción basura en Ajustes

## 0.11.1-beta rev.bl — Abliterated: sin fuga de ficha + autodescripción

- System: prohibido volcar bloque de apariencia en inglés / con !!! en el chat
- Post-proceso: stripLeakedVisualDescription quita hojas visuales pegadas al final
- Género femenino forzado (Niamh / novia) — evita «todo tuyo»
- Continuar escribiendo: mantiene el mismo modelo del mensaje previo
- Polish de descripción: resuelve modelo cargado en LMS (no id fantasma)
- Guardado de visualDescription sin prefijos !!!

## 0.11.1-beta rev.bk — Fase live, iniciativas, flujo relación, cumpleaños, refine robusto

- Persiste scenePhase live en cada turno (postReply)
- Más variantes de propuesta íntima; menos frecuencia; evita repetir plantillas recientes
- UI Flujo de relación (profesional → compañero → cercanía → íntimo)
- Refine INTIMACY_FIRST resuelve modelo cargado en LMS (no falla si settings apunta a id viejo)
- Celebración de cumpleaños (1×/año si hay fecha de nacimiento)
- Chip de fase oculto en modo profesional / solo asistente temprano

## 0.11.1-beta rev.bj — Respuestas largas sin corte en RP

- Eliminados topes 384/768 tokens en mensajes cortos del usuario (causaban "soy toda tu…")
- Suelo de generación local ~1536–2048+ tokens; techo 4096
- Detecta corte a mitad de frase y marca limited → botón Continuar
- Reintento por overflow reduce menos el maxTokens (×0.9, mínimo 1024)

## 0.11.1-beta rev.bi — Refine LLM de INTIMACY_FIRST

- Tras el extractor heurístico, el modelo local reescribe la primera memoria (tono natural, anclado al diálogo)
- Validación: rechaza plantillas de iniciativa, meta-comentarios y textos demasiado cortos
- Fallback seguro al heurístico si no hay runtime local o falla la llamada
- Cableado en «Reconstruir» (pestaña Íntimo) y al detectar primera vez en postReply

## 0.11.1-beta rev.bh — Fase live, tab Íntimo, sin iniciativas en memoria

- Chip de fase usa mensajes recientes (escena activa aunque relationship diga idle)
- Extractor ignora plantillas de iniciativa / «acercarme un poco más…»
- Pestaña Memoria: Usuario | Asistente | Íntimo | Agenda (Íntimo solo si hay contexto íntimo/opt-in)
- parseScenePhase elige la señal más activa entre facts y relationship

## 0.11.1-beta rev.bg — Bloques restantes intimidad

- mergeUserMemory protege INTIMACY_* (no se pierden al cap de hechos)
- Chip de fase íntima en cabecera del chat
- Reconstruir desde cualquier chat (selector)
- Auto-privado retroactivo de chats con señales íntimas si ya hay INTIMACY_FIRST

## 0.11.1-beta rev.bf — Nombre identidad vs trato

- userName (identidad) separado de preferredName (cómo le dicen)
- Extractor: ya no toma «soy tuyo» como nombre; «me llamo/mi nombre es» → identidad; «llámame» → trato
- UI Memoria: dos campos; auto-cura preferredName inválido (tuyo) al abrir el panel

## 0.11.1-beta rev.be — INTIMACY_FIRST más amplio y nombre correcto

- Ya no usa "tuyo"/apodos de trato como nombre del usuario (resuelve Nahum desde chat/resumen)
- Narrativa estructurada en líneas, más citas, ventana de escena más ancha (~4.2k chars)
- Reconstruir con forceFirst regenera y mejora la memoria privilegiada existente

## 0.11.1-beta rev.bd — Candado no deja la UI en blanco

- Pantalla de PIN con estilos inline (siempre visible, z-index máximo)
- Con candado activo solo se muestra el gate (no UI vacía detrás)
- Modo discreto: bloquea solo al ocultar la pestaña/documento (no cada blur)
- Candado mal configurado se auto-desactiva
- Tras 3 PIN fallidos: botón de emergencia para quitar el candado
- Quitar candado deja la sesión usable

## 0.11.1-beta rev.bc — Sección Intimidad visible y separada

- Bloque «Sección especial · Intimidad» más visible (borde rosa, título claro)
- Tags INTIMACY_* salen de «Hechos recordados» y viven solo en esa sección
- Botón reconstruir más evidente

## 0.11.1-beta rev.bb — Intimidad I5–I8

- I5: panel Memoria íntima en Ajustes→Memoria (muestra INTIMACY_FIRST + fase + botón reconstruir)
- I6: auto chat privado al escribir memoria íntima
- I7: (ya) disabled + un residente; sin cambios extra
- I8: tests en System Report (extractor, fase, protect, live session)

## 0.11.1-beta rev.ba — Intimidad I1–I4 + extractor

- Extractor aparte: INTIMACY_FIRST (amplio), INTIMACY_MEMORY, INTIMACY_PHASE
- I1 scenePhase: idle → invited → open → scene_active → aftercare
- I2 primera vez privilegiada (no se pierde al trim de facts)
- I3 notas cortas de escenas posteriores
- I4 prompts: aftercare, no re-permiso en escena, framing first_shared
- postReplyFinalize aplica extractor sobre el chat activo (recupera escena ya ocurrida)
- Iniciativa formal bloqueada en scene_active / aftercare

## 0.11.1-beta rev.az — Iniciativas de cercanía menos robóticas

- No re-pide permiso si intimacyOpen, etapa adult ya activa, o la escena ya es explícita
- Variantes de texto (deja de repetir el mismo párrafo)
- Cooldown más largo; probabilidad de propuesta formal más baja
- Prompt de etapa: si ya hubo aceptación, continúa natural sin plantilla

## 0.11.1-beta rev.ay — Build fix + notificación → chat

- Repara sintaxis rota en `loadLmStudioModel` (build esbuild)
- Click en notificación OS: enfoca ventana y abre superficie de chat (cierra ajustes/overlays)

## 0.11.1-beta rev.ax — No cargar modelos desmarcados

- Match de disabled: qwen/qwen3-14b ≡ qwen3-14b (sin confundir 8b/32b)
- Auto excluye deshabilitados del catálogo elegible
- Residente en VRAM deshabilitado se ignora (no “current”)
- Si localModel en settings está desmarcado, se limpia antes de decidir

## 0.11.1-beta rev.aw — Stream merge (espacios) + sin doble volcado

- mergeStreamToken ya no descarta deltas cortos repetidos (« de», « la») → evitaba «míoNahum»
- Stream local: no re-inyecta el cuerpo completo al terminar (solo si casi no hubo deltas)
- Formato markdown se conserva en el texto; al cerrar el stream ReactMarkdown lo pinta

## 0.11.1-beta rev.av — Auto no recarga de más

- Antes: a veces se cargaba el modelo de settings, luego Auto lo expulsaba y cargaba otro
- Ahora: se lee el residente en VRAM (LMS) **antes** de decidir
- Preferencia fuerte por mantener el ya cargado (minDelta↑)
- Lifecycle unload/load solo si el destino **no** es ya el único residente
- Intimacy: runLifecycle solo cuando hay cambio real de modelo

## 0.11.1-beta rev.au — Streaming local + timeouts largos

- Causa: proxy local sin stream + timeout 3–5 min mientras LMS seguía a ~5 t/s → abort/reintento («reinicia»)
- `net:localFetchStream`: SSE vía main → UI progresiva en chat local
- Timeouts POST local hasta 30 min; watchdog UI no aborta la petición LMS
- Mensaje de aviso más claro (generación en segundo plano)

## 0.11.1-beta rev.at — Privacidad propia (bloque B)

- Candado PIN local (PBKDF2), sin Windows Hello ni biometría del SO
- Auto-lock por inactividad + modo discreto (blur / bloqueo al ocultar ventana)
- Chats privados (título oculto en sidebar)
- Export JSON de privados exige PIN si el candado está activo
- Ajustes → Memoria → panel Privacidad / Candado

## 0.11.1-beta rev.as — Primer uso + edad (bloque C)

- Wizard: paso de personalidad abre CharacterSetupAssistant (obligatorio para continuar)
- Wizard: paso cumpleaños / fecha de nacimiento (local)
- Settings: userBirthDate, ageGateCompleted, hasCompletedCharacterSetup
- age-gate: evaluateAgeGate, effectiveAdultIntimacyOptIn; router y UI respetan 18+
- Memoria usuario: campo DOB + checkbox adulto deshabilitado si menor

## 0.11.1-beta rev.ar — Concordancia de género (bloque A)

- A1: system prompt refuerza femenino/masculino e íntimo («toda tuya» / «todo tuyo»)
- A2: post-proceso `correctSelfGenderSpanish` en pipeline de respuesta
- A3: tests vitest gender-agreement + pronoun hint
- A4: UI Personalidad recomienda fijar género (no Auto) en chats íntimos

## 0.11.1-beta rev.aq — Harness no interrumpe intimidad

- «muéstrame lo que puedes hacer» en RP ya no dispara lista de plugins/capacidades
- Solo «¿qué puedes hacer?» / «lista de capacidades» (meta-app) van al host
- Evita cortar conversaciones íntimas con informes de herramientas

## 0.11.1-beta rev.ap — Texto enriquecido en burbujas

- Usuario y asistente renderizan markdown (negrita / cursiva / listas)
- Emparejado de `*` y `_` más robusto; quita asteriscos sueltos de RP
- Solo el streaming parcial se muestra en texto plano (hasta que cierra el turno)

## 0.11.1-beta rev.ao — Descripción visual: schema + CORS

- Causa 1: `SettingsSchema` rechazaba `character` (role/gallery) → no se guardaba ni borrar ni regenerar
- Soft-accept del merge de character si el schema falla
- Galería: role libre, max 48 ítems, id opcional
- Polish LMS vía `localHttp` (IPC main) — sin CORS / OPTIONS vacío

## 0.11.1-beta rev.an — Timeouts para modelos grandes (Gemma 26B)

- Watchdog del chat: ≥10 min (hasta 20) según localTimeoutMs — no cortar a los 4 min
- Stream local: gracia hasta el **primer token** (prefill lento) + idle ≥10 min
- LM Studio provider timeout 15 min; localMaxTokens por defecto 3072
- Mensaje de error más claro si aún se agota el tiempo

## 0.11.1-beta rev.am — Descripción visual editable y limpia

- Sanitiza prefijos `!!!` de VLMs
- Regenerar usa avatar o galería (filePath → dataUrl)
- Botón **Borrar texto** + edición manual sin bloquear
- Polish también vía LM Studio; Preparar visión explica el siguiente paso

## 0.11.1-beta rev.al — Historial companion a prueba de cierres

Regla: el vínculo no se pierde por un crash o un hot-reload.

- Escritura **atómica** de chats (`*.tmp` → rename)
- Snapshots rotativos en `userData/chats-backup/{id}/` (últimos 8)
- Volcado a disco **después de cada respuesta** completada
- Autosave cada **45 s** + al ocultar/cerrar ventana
- Recuperar chats también lee snapshots (el más rico gana)

Futuro (ingresos): respaldos en nube / disco externo — fuera de alcance ahora.

## 0.11.1-beta rev.ak — Recuperación profunda + diag LM Studio

- Recuperar chats: disco + todas las claves localStorage de chats; detalle disco vs local
- Autodiagnóstico: sonda LM Studio `/v1/models` además de Ollama
- «Modelo local» ya no marca vacío si Gemma está en LMS

## 0.11.1-beta rev.aj — Recuperación de chats

- IPC `files:listChatBodies` + `recoverChatsFromDisk` (merge por id de mensaje)
- Sidebar: **Recuperar chats** y **Respaldar ahora**
- Boot: recuperación automática desde userData/chats
- Autodiagnóstico: check de respaldos en disco
- Si hay hueco de historial, el LLM puede sugerir «Recuperar chats» (sin inventar msgs)

## 0.11.1-beta rev.ai — Guardarropa a prueba de pérdida

- Nunca borrar dataUrl del settings si no hay `filePath` en disco
- `ensureCharacterVisualsOnDisk` antes de adelgazar / al boot / al rehydrate
- `files:listWardrobe` + recuperación de huérfanos en la galería
- Copia en `userData/wardrobe-backup/` al guardar cada imagen
- Lectura desde backup si falta el original

## 0.11.1-beta rev.ah — No perder historial de chat

- Eliminado el recorte forzoso a 40 msgs en partialize (causa de pérdida al actualizar)
- Spill a disco siempre del snapshot **completo** en memoria, no del JSON recortado
- Hidratar = merge por id de mensaje (LS ∪ disco)
- beforeunload / pagehide / visibility: flush a disco
- LS hasta 200 msgs/chat; emergencia de cuota sigue existiendo pero tras intentar spill

## 0.11.1-beta rev.ag — Formato visual + * más limpios

- Normalización * : empareja o elimina huérfanos; quita * pegados a emoji/puntuación
- Barra sobre el input: **N** / *I* / lista (markdown que el LLM ya entiende)
- Tester: md-strip-emoji-stars, md-wrap-bold

## 0.11.1-beta rev.af — Markdown companion (cursiva / *acciones*)

- `balanceSingleAsterisks`: cierra `*` huérfanos para que Gemma/RP no deje asteriscos crudos
- `em` en MessageBubble: cursiva visible
- Tester MD normalize

## 0.11.1-beta rev.ae — Un solo modelo LMS + UTF-16

- Causa del Channel Error: surrogate huérfano (`\ud83d`) en system prompt → `sanitizeLoneSurrogates` en body OpenAI-compat
- `ensureLmStudioSingleResident` antes de cada chat/stream local
- `switchLmStudioToModel` con lock serializado + pasadas de unload hasta ≤1 chat model
- `docs/MISSION.md` objetivo Jarvis + companion
- Tester: `phase9-*`

## 0.11.1-beta rev.ad — STT (dictado)

- Web Speech API (es-MX): hook `useSpeechToText` + botón Mic en ChatInput
- Errores en español (permiso, sin voz, red, no soportado)
- No auto-envía: rellena el cuadro de texto
- Tester: `phase8-*` + plan-gap-stt deja de ser skip

## 0.11.1-beta rev.ac — Chats en disco + biblioteca consciente

- Spill: `userData/chats/{id}.json` + cola de 40 msgs en localStorage
- IPC: `files:saveChatBody` / `readChatBody` / `listLibrary`
- Biblioteca sidebar: sección «En disco» + preview
- LLM: bloque `[BIBLIOTECA_LOCAL]` en cada turno
- Boot: hidrata chats spillados
- Tester: `phase7-*`

## 0.11.1-beta rev.ab — Fase 6 imagen UX jobs

- `job-ux.ts`: fases en español, progreso suavizado, errores humanizados (timeout/Forge/FaceID/cancel)
- `chatImageFlow`: barra live + mensajes de fallo sin volcar stack técnico
- Tester: `phase6-*`

## 0.11.1-beta rev.aa — Fase 5 companion

- K1: cooldown foto 36h + mín. 14 mensajes + random ~12%
- K2: tags/galería ya con autosave (sin cambios rotos)
- K3: `import-memories` + UI en Memoria (JSON LMS/Ollama → likes/facts, no chat entero)
- Tester: `phase5-*`

## 0.11.1-beta rev.z — Fase 4 persistencia + resiliencia LMS

- Runtime: `classifyRuntimeError` + mensajes ES (image/mmproj/OOM/…)
- OpenAI-compat: `sanitizeMessagesForModel` no envía imágenes a modelos solo-texto
- Chats: si hay `filePath`, no se guarda el extracto completo en localStorage
- Boot: paso «Chats e índices» + `persistMissingChatAttachments`
- Tester: `phase4-*`

## 0.11.1-beta rev.y — Fase 3 documentos + uncensored heretic

- D1: `files:readTextPath` + `hydrateAttachmentTextsFromDisk` antes del tramo progresivo
- D2/D3: tests avance «sigue» / cap. N + reglas opinión larga (sin ###)
- D4: refine rolling con LM Studio OpenAI-compat si hay base local
- Catálogo intimacy: reconoce `heretic` / uncensored (p. ej. gpt-oss-20b-heretic-uncensored)
- Tester: `phase3-*` P0

## 0.11.1-beta rev.x — Fase 2 catálogo / LMS

- C1: `dedupeCatalogByFingerprint` + UI Modelos (live gana)
- C2: `diskOnly` / `autoEligible`; badge «solo disco»; Auto no elige solo-disco
- C3: rescan disco al refrescar Modelos
- C4: unload LMS solo con state loaded/active
- C5: `lmStudioApiToken` en settings + Bearer en load/unload
- Tester: `phase2-*` P0

## 0.11.1-beta rev.w — Fase 1 router contrato

- R1: `decideAutoRoute` (`model-router.ts`); host solo discovery + settings + lifecycle
- R2: `src/core/routing/route-scores.md`
- R3: `docs/adr/001-model-disable-exact.md`
- R4: pin cede en intimacy si hay abliterated (`docs/adr/002-auto-route-precedence.md`)
- R5: sticky por conversación; clear al cambiar chat / opt-in off
- Tester: `phase1-*` P0

## 0.11.1-beta rev.v — Fase 0 Auto (A1–A5)

- A2: tests fingerprint + mergeDisk (1 fila abliterated)
- A1: classify «besar labios» + resolveIntimate → abliterated (Tester P0)
- A3: `switchToModel` único (`model-lifecycle.ts`); Auto usa solo ese path
- A5: meta ruta `task` + `from→to` + `lifecycle: …`
- A4: `isNearEchoOfPrevious`; marca eco + fuerza thinking off 5 min; abliterated sin thinking
- Tester: bloque `phase0-*` P0

## 0.11.1-beta rev.u — Dedup abliterated + sin thinking en uncensored

- `modelFingerprint`: cuantización se quita **antes** de separadores → unifica `mlabonne_qwen3-14b-abliterated` (API) y `…-Q6_K_L` (disco)
- OpenAI-compat: `enable_thinking=false` en abliterated/uncensor/dolphin (menos eco/repetición de historial)
- Penalties locales algo más altas en esos ids

## 0.11.1-beta rev.t — Auto intimacy + un solo modelo en VRAM

### Intimidad / Auto
- Léxico intimidad (soft/mid/strong) + frases ES/EN (`intimacy-lexicon`)
- Ruta `intimacy` con opt-in / stage íntimo / rol novios
- Disable de modelos **exacto** (no fuzzy): desmarcar un id openai-compatible ya no anula el abliterated de disco
- `preferLiveAbliteratedId`: mapea disco → id API cargable
- `resolveIntimateModelId` prioriza pool abliterated/uncensor

### Memoria de modelos (un solo residente)
- LM Studio: `POST /api/v1/models/load|unload` + listado `/api/v0/models` con `state`
- Tras switch: segunda pasada unload de todo lo que no sea el keep
- Ollama: `unloadAllExcept` sin vaciar si keep no está en Ollama
- Iniciativa: mismo modelo que el chat (sin segundo LLM de reintento)

### Persistencia / UX
- `kawaii-chats-v1`: thin docs/imágenes, tope mensajes, recovery de cuota
- Markdown burbuja: sin h2/h3 duplicados; normaliza `###` mid-párrafo
- Lectura progresiva: avance de capítulo + límites de extracto

### Docs
- Esta entrada; `APP_REVISION = t`

## 0.11.1-beta rev.o — Quota localStorage + avatar 20MB

- partialize settings sin dataURLs grandes; safeStorage sin throw
- purge agresivo + retry si QuotaExceeded
- Avatar hasta 20MB → disco wardrobe (no límite 2MB artificial)

## 0.11.1-beta rev.n — I4–I7 imagen

- I4 filePath → FaceID (kawaii-file + hydrate en main)
- I5 cascade smart: Fast local → cloud con diagnostics
- I6 CTAs error: Arrancar Forge / Fast / Smart
- I7 tests P0 contract + identity filePath

## 0.11.1-beta rev.m — I1/I2/I3 generación de imagen

- I1 gen-contract + job phase logs
- I2 resolve Forge: unload LLM, verify sdapi, 1 restart controlado
- I3 perfiles fast/balanced/quality; FaceID batch=1; retry Fast en batch

## 0.11.1-beta rev.l — C1–C5 catálogo + route íntimo

- C1 hardwareModelBudget (comfort/ok/skip, resumen UI)
- C2 abliterated prioritario; RP opcional (Tifa) oculto por defecto
- C3 localModelIntimate + task intimacy + sticky 2 min
- C4 Usar para íntimo + filtro RP + presupuesto en Modelos
- C5 tests unitarios + Tester

## 0.11.1-beta rev.k — toast negativa → catálogo

- detectModelRefusal + tip con cooldown 25 min
- Toast con CTA «Abrir catálogo de modelos» (kawaii:open-settings)
- SettingsModal initialSection=models

## 0.11.1-beta rev.j — R3/R4/R5 modelos + boundary + tests

- Catálogo companion uncensored (Dolphin, Hermes, tags)
- Auto-route favorece uncensored si adultIntimacyOptIn
- Soft-no con TTL 7d y reapertura por frase del usuario
- Tester P0/P1 intimacy + catálogo

## 0.11.1-beta rev.i — R1/R2 vínculo + opt-in adulta

- Stages: intimate_adult solo con opt-in + aceptación
- UI Memoria: chips de nivel + toggle cercanía adulta
- Propuestas de cercanía con Sí / Ahora no / Prefiero no
- Reglas de prompt por etapa y consentimiento

## 0.11.1-beta rev.h — wardrobe hydrate/purge + wish

- Hidratar dataUrl desde filePath al rehydrate de settings
- Purgar dataURL grandes tras persistir a disco (límite ~48k chars)
- Iniciativa: pedir look nuevo en texto (sin generar imagen) + WARDROBE_WISH en memoria

## 0.11.1-beta rev.g — wardrobe disco + dual primary + autosave

- userData/wardrobe/ via files:saveWardrobeImage
- facePrimaryUrl (FaceID) ≠ visualImageUrl (chat)
- Auto-guardado de título/tags/rol/intimidad en el editor

## 0.11.1-beta rev.f — wardrobe W4/W5

- Iniciativa visual: propone cambio de foto principal (Sí/No), cooldown 3h, no en stranger
- Botón «+ Guardarropa» en autorretratos generados
- approveImageToWardrobe / setChatPrimaryFromWardrobe

## 0.11.1-beta rev.e — wardrobe W2/W3

- Modelo wardrobe + migrate/enrich no destructivo de visualGallery
- pickWardrobeRefs: cara + style por tags/prompt
- planIdentityLock usa wardrobe (fallback legacy)
- Auto-enrich al abrir guardarropa en Ajustes

## 0.11.1-beta rev.d — guardarropa W1

- Galería: editor por imagen (título, rol, tags, intimidad)
- Lightbox con navegación
- Presets de tags; eliminado input global confuso
- identity-ref usa role/tags al puntuar refs FaceID

## 0.11.1-beta rev.c — títulos de chat

- Título inicial = tema derivado (no el texto crudo del primer mensaje)
- Renombrar en sidebar + 2–3 sugerencias (heurística + LLM opcional)
- Re-etiqueta títulos viejos que eran truncado del primer mensaje

## 0.11.1-beta rev.b — memoria largos + citas + plugins

- Favoritos del usuario como anclas estables en chats largos (≥16 msgs)
- Citas web como chips clicables bajo el mensaje
- Plugins: catálogo de tools + feedback de última ejecución
- Iniciativa: anti-repetición por solapamiento de stems

## 0.11.1-beta rev.a — línea de desarrollo (sin empaquetar)

- Política: solo `APP_REVISION` hasta 0.11 estable o 0.12
- Base de código = features listadas bajo 0.11.1-beta + trabajo posterior en revs

## 0.11.1-beta — Primera beta instalable

- Resumen LLM del tramo (refine async del rolling summary tras lectura progresiva)
- Ollama: reintentos serve + app Windows + mensajes de descarga
- Web: fuentes clicables en el pie del mensaje
- Plugins: IPC `plugins:run` / `plugins:roots`
- Auto-update: electron-updater + Ajustes → Avanzado → Buscar actualizaciones
- Empaquetado NSIS + portable (Windows x64)
- Wizard: modo Solo cloud para PCs sin modelo local; enlaces Ollama / LM Studio y verificación de requisitos
- Lectura de documentos: map-reduce heurístico en resumen rolling; reseñas más densas; Continuar escribiendo transparente (chip de app)
- Carpetas separadas: `user-uploads` (originales) vs `app-context` (extractos)
- Ollama: arranque con espera ~45s + hint de descarga
- Web 0 hits: no inventar fuentes
- Forge no arranca al boot; idle release de VRAM
- Tester Essential + UI journey por versión
- Docs: `docs/BETA-0.11.md`, smoke 0.11

## 0.10.10 rev.be — Modelos deshabilitados + web iniciativa + biblioteca + continuar

- Auto **no** reabre el catálogo completo si el usuario deshabilitó modelos (pool vacío → null)
- Match de `disabledLocalModels` más estricto
- Iniciativa: web solo con tema claro en líneas del **usuario** (no por gustos genéricos); meta web solo si hubo modelo + hits
- Iniciativa respeta modelos deshabilitados
- `standingInstructions` en memoria de usuario + inyección por turno
- Preguntas de progreso de lectura usan estado guardado de documentos
- Botón **Continuar lectura** + biblioteca de adjuntos en el lateral

## 0.10.10 rev.bd — Web search operativa + iniciativa proactiva

- Backends: Wikipedia en paralelo, Google News RSS, Brave HTML + cascade existente
- `shouldAutoWebSearch` + `suggestInitiativeSearchQuery`
- Chat: web automática en temas actuales si `webSearchEnabled`
- Iniciativa: puede buscar y pasar hits al modelo; meta con web hits
- 0 hits: no inventar hallazgos

## 0.10.10 rev.bc — Lectura progresiva + resumen rolling (docs largos)

- `document-reading-state.ts`: cursor por capítulo, resumen compacto de tramos ya leídos (patrón refine)
- `buildDocumentsWithState`: persiste progreso; «sigue» / capítulo N avanza de verdad
- Recuperación de texto desde historial si el usuario no re-adjunta el archivo
- `documentReadingStore` (localStorage): puntero + resumen por conversación
- Soft-complete y párrafos más robustos en respuestas largas cortadas a media frase
- Smoke: contratos progressive + reading state + orchestrator wire

## 0.10.10 rev.bb — M0+M1 dual memory + backup gate

- assistant-memory / dual-memory / memory-backup-gate modules
- Snapshot user memory before clear; restore vs start fresh in settings panel
- Settings: assistantMemory, memoryGatePending, relationshipState shell
- Orchestrator injects assistant memory prompt when present

## 0.10.10 rev.x

### E-ORCH-2
- orchestratorRun.ts (runOn + cloud queue)
- orchestratorTypes.ts

## 0.10.10 rev.w

### chatOrchestrator modular
- orchestratorProviders.ts
- orchestratorWebSearch.ts

## 0.10.10 rev.v

### Monoliths
- chatMusicFlow extract from useChat

## 0.10.10 rev.u

### Checkpoints message + capability replies
- modelsCount fallback disco/sync (sd-models 500)
- chatCapabilityReplies extract

## 0.10.10 rev.t

### Fix Forge start from chat
- Preflight GPU no bloquea arranque
- Probe API antes de preflight
- ensureForgeReady: más puertos + strip GPU scare

## 0.10.10 rev.s

### E-USECHAT-2 + E-IMG-GEN
- chatMediaPlan.ts
- image-ipc-generate.ts + shell image-ipc

## 0.10.10 rev.r

### useChat modular (parcial)
- chatNotify.ts, chatLocalShortcuts.ts
- useChat ~1326 LOC (antes ~1583)

## 0.10.10 rev.q

### image-ipc modular
- image-pollinations.ts
- image-ipc-meta.ts (health/models/folders)
- image-ipc.ts ~generate only + secureStore via globalThis

## 0.10.10 rev.p

### E-FORGE-RT
- forge-launch.ts: root, python, webui-user, bat launcher
- forge-runtime ~935 LOC (ciclo vida)
- fix orphan syntax post-ports extract

## 0.10.10 rev.o

### E-FORGE-RT (parcial)
- Nuevo src/main/forge-ports.ts (puertos + probe/scan health)
- forge-runtime reexporta; ~200 LOC menos de proceso puro

## 0.10.10 rev.n

### E-FAILMEM
- start_forge nunca bloqueado por cooldown
- éxito Forge limpia fallos de la familia health/start/probe
- mensajes sin URL :7890; humanize oculta omit health si start OK

## 0.10.10 rev.m

### Fix health Forge puerto muerto
- refreshForgeHealth: limpia baseUrl muerto (:7890); mensaje genérico 7860-7890
- strip fetch failed @ URL en humanize y health_forge
- Versiones: package + shared + renderer alineados 0.10.10 rev.m

## 0.10.10 rev.l

### E-TC
- scripts/typecheck-gate.mjs (tsc web+node si typescript instalado)
- engines node >=20
- npm run typecheck:gate

## 0.10.10 rev.k

### E-SMOKE+
- smoke-step3: contratos E-INIT, E-HMSG2, E4, planner, health_forge
- verify-step1: mismos contratos

## 0.10.10 rev.j

### E4 identity-match
- plugins/identity-match + tools/identity_match.py (analyze + score)
- host tools analyze_identity_refs, score_identity_match
- registry + catalog

## 0.10.10 rev.i

### E-HMSG2
- health_forge: ok solo si running; sin JSON; stopped=fail
- strip GPU NVIDIA scare
- LM Studio no se sugiere en flujos Forge

## 0.10.10 rev.h

### E-INIT fix fuerte
- Timer por tiempo absoluto desde ultimo mensaje user (no reset por settings genéricos)
- Streaming: reintento 4s, no reinicio del intervalo completo
- Modo fijo: sin horario silencioso; idle ~40% del intervalo
- Plantilla inmediata si modelo es LM Studio (id con /); Ollama LLM timeout 12s
- Harness no bloquea iniciativa; console.debug [initiative]

## 0.10.10 rev.g

### E-HMSG + E-INTENT
- planner: revisa Ollama/LM/Forge -> get_app_status
- start_forge human summary (R2 note not error)
- humanize start_forge/health_forge
- catalog phrases

## 0.10.10 rev.f

### E-INIT iniciativa
- shouldSendInitiative: waitMinOverride + minUserIdleMs (modo fijo 1 min ya no choca con gate de 3 min)
- useConversationInitiative: no reinicia el timer en cada pointer/key (solo mensajes user + settings)
- maxPerDay 8; reanuda al salir de actividad (mini-juego)
- Test: fixed mode short idle

## 0.10.10 rev.e

### E3 checklist release honesto
- docs/RELEASE-0.10.md reescrito para 0.10.10 (auto + manual + limitaciones)
- Criterio de uso diario separado de “perfecto”

### Limitaciones 0.10.x (declaradas)
- Plugin identity-match (E4) pendiente
- Typecheck global puede fallar fuera de módulos recientes
- R2 unload prioritario en Ollama; LM Studio best-effort
- Hi-Res 2K puede saturar VRAM baja
- FaceID sin score InsightFace no garantiza similitud numérica

## 0.10.10 rev.d

### E2 contratos automatizados
- verify-step1: R2 unload, forge-runtime skipUnload, ensureForgeReady, preload models:unloadLocal, forge-api-resolve, image-ipc wire, image-size, subject-prompt
- smoke-step3: archivos + recover_settings/web_search en hostTools + R2/resolve
- npm run release:check = verify + smoke (ambos OK)

## 0.10.10 rev.c

### E1 ingeniería
- Nuevo : resolveForgeApiForGeneration (status → scan → start → probe)
-  tryA1111 delega en ese módulo (~40 LOC menos de lógica duplicada)

### Aprendizaje face corrections r2
- Módulos pequeños con contrato claro (mismo estilo que image-size / subject-prompt)

## 0.10.10 rev.b — engineering docs

### Ingeniería
- docs/ENGINEERING.md: carril E0–E4, inventario LOC, reglas de módulo
- ROADMAP reorientado: ingeniería antes que features nuevas
- package.json kawaiiRevision alineado a b

## 0.12.0-beta rev.ic

- **M0 incremental — snapshot puro:**
  - `createMemorySnapshot` deep-clona fuentes (`structuredClone`) — caller nunca mutado.
  - `analyzeMemorySnapshot`: inspección pura de duplicados en arrays comunes y orígenes nulos.
  - `verifyMemorySnapshot`: valida schema y hash de integridad para reimport seguro.
  - Tests cubren no-mutación, detección y rechazo por mismatch.
  - M0 parcial; sin importador completo ni data real tocada.

## 0.12.0-beta rev.jv

### Plan C — C1 pure policy
- `decideContinueWriting` pure: returns 'none' | 'offer' | 'auto'.
- Wired in useChat (auto-continue only on 'auto') and orchestrator (limited = decision !== 'none').
- Builds on existing shouldOfferContinueWriting + looksIncomplete.
- Tests added for C1 policy.
- No expansion of memory collection or initiative.

