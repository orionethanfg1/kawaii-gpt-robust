# Estado del proyecto

| Campo | Valor |
|-------|--------|
| Versión | **0.12.0-beta** |
| Revisión | **rev.km** |
| Fuente de verdad del objetivo persistente | `docs/PERSISTENT-JARVIS-ROADMAP.md` |
| Fecha de esta nota | 2026-12-26 |

## Gates memoria (M)

| Gate | Estado |
|------|--------|
| M0 snapshot export/import + confirm | **Cerrado** (rev.ke: análisis recursivo/anónimo) |
| M1 pure (write-gate, forgotten, harness reinicio) | **Cerrado** (rev.ke conserva `updatedAt` al migrar; E2E Electron real **abierto**) |
| M2 pure + corpus + review queue/UI | **Cerrado** (ampliar corpus sigue siendo mejora continua) |
| M3 retrieval tipado + cableado orquestador | **Cerrado** (rev.jo pure, **rev.jv** wire) |
| M4 goals durables + iniciativa por objetivo | **Pure cerrado (rev.km)**; falta UI de aceptación/edición y E2E iniciativa-por-objetivo |

## Continuar escribiendo (C)

| Gate | Estado |
|------|--------|
| C0–C6 estabilidad continue/stitch | **C1–C4 implementados** (misma burbuja, política común, auto-continuación acotada y prompt anti-eco); falta smoke manual C6 y validar C5 integrado |
| Memoria en continuación | **rev.ka:** la respuesta del asistente y los efectos relacionales esperan a completarse; continuación reusa el turno visible original, no la instrucción `[APP]` |

## Otros

| Track | Estado |
|-------|--------|
| D0–D3 documento/elenco | **rev.kf:** DOCX nuevos usan lectura y memoria por defecto; resumen de capítulo LLM en segundo plano e índice contextual sin reabrir la fuente por una mención genérica. Smoke manual pendiente. |
| B1.1+ fakes/E2E regresión | Abierto (fallos baseline conversation conocidos) |
| T conciencia temporal/clima | **Cerrado parcial→T3 (rev.jv session durable)** |
| Iniciativas | **rev.ki:** estado durable parcial (rev.kh) + autodiagnóstico determinista en Ajustes → Tester con lectura local acotada; falta validar logs reales/UI Electron, terminar pruebas de reinicio, ampliar correlación y reparar solo con aprobación |
| A actividades (ajedrez/aventura/resumen) | Planificado (no implementado) |
| Archivos / harness | **B1-F implementado parcialmente (rev.kd); validación Electron abierta**. `list_library` enumera raíces gestionadas y navega/pagina un nivel a la vez; lectura limitada solo a petición; mutación y edición requieren preview/aprobación UI y ticket exacto de un uso. Las pruebas IPC focalizadas pasan. Sin raíces externas ni shell |

## B1-F — estabilización de archivos

Antes de ampliar iniciativa o dar acceso a carpetas externas, cerrar el recorrido de archivos en las carpetas que Kawaii ya administra:

1. **Implementado:** inventario de raíces administradas y navegación/paginación acotada a un nivel por solicitud; no recorre ni lee contenidos automáticamente.
2. **Implementado:** lectura de texto bajo petición, con límite; `read_text_file` devuelve un fragmento acotado al modelo.
3. **Implementado:** mutaciones limitadas a archivos regulares en carpetas administradas, sin sobrescritura y con preview.
4. **Implementado:** edición con diff completo visible; tickets de un solo uso y caducables ligados a operación, path, destino/nombre, hash del contenido nuevo y hash del archivo original revisado. `confirm:true` no es consentimiento.
5. **Pruebas focalizadas:** cubren navegación/paginación, rechazo de rutas externas, symlinks/junctions, correspondencia/expiración/uso único de tickets y el IPC de lectura/listado/mutación/edición. La prueba IPC también verifica destino alterado, replay, fuente editada y que `confirm:true` no autoriza. **Pendiente:** errores de disco y smoke E2E Electron siguiendo [SMOKE-0.12.md](./SMOKE-0.12.md).

**No incluye:** acceso genérico al disco, shell libre ni activar `trustedFileRoots` externamente. La expansión a carpetas elegidas por el usuario requiere un bloque separado con selector nativo, permisos revocables y persistencia de consentimiento.

## Documentación canónica

- Objetivo Jarvis/companion: `docs/PERSISTENT-JARVIS-ROADMAP.md`
- Changelog de revisiones: `CHANGELOG.md`
- Misión producto: `docs/MISSION.md`

Los snapshots y notas de estado históricos anteriores a rev.kb se conservan como evidencia cronológica; para el estado actual se usa esta tabla y el encabezado vigente del roadmap.

## Iniciativas y autodiagnóstico — rev.ki

- La personalidad/relación decide hablar o callar. `SILENCIO` explícito se respeta por el intervalo; las respuestas naturales, incluso breves y sin etiqueta, no se pierden por el parser.
- El canal de razonamiento ya no se usa como texto visible. Borradores locales de propuestas no se envían si falta composición del LLM.
- El scheduler aplica cooldown mínimo y backoff exponencial limitado ante salidas vacías/fallos; sin conversación activa/vacía termina el timer. El estado se guarda en `userData/initiative-scheduler-v1.json`, con CAS, lease antes de generación y reconciliación por ID del mensaje. La ejecución con la app cerrada y el smoke Electron de reinicio siguen en B6.
- Se unificó el bloque temporal del turno y la franja del día usa la zona horaria del bloque.
- La app ya guarda eventos técnicos locales sin prompts ni cuerpos HTTP en `diagnostics/local-runtime.jsonl`; el análisis determinista se implementa en rev.ki y la reparación aprobada por el usuario sigue pendiente.
- **Autodiagnóstico rev.ki:** Ajustes → Tester lee hasta 250 eventos recientes por IPC con campos de lista permitida, los analiza con reglas puras y muestra causa probable, evidencia y siguiente paso. No usa LLM, no exporta contenido ni ejecuta reparaciones; los fallos genéricos del proveedor se marcan como contexto no correlacionado.
- Persistencia: 7 pruebas nuevas para validación/versionado, entrega recuperada, lease activo/vencido, CAS concurrente y estado corrupto.
- Validación rev.kh: **42 pruebas focalizadas aprobadas en 9 suites**, `npm run build` aprobado; `npm run typecheck` sigue fallando por diagnósticos preexistentes (incluidos contratos/nullabilidad en preload y chatStore). No aparecieron errores de tipo en el módulo de estado, IPC ni hook.
- Validación rev.ki: **50 pruebas focalizadas aprobadas en 11 suites** y `npm run build` aprobado. `npm run typecheck` sigue fallando por errores preexistentes en `preload`, `SystemTesterPanel` y nulabilidad de `chatStore`; no reporta errores en el analizador, lector IPC ni panel nuevo. Falta el smoke visual dentro de Electron con logs reales.
- Plan, límites de privacidad, checklist y gates: [INITIATIVE-STABILITY-PLAN.md](./INITIATIVE-STABILITY-PLAN.md) y [COMPANION-SMOKE.md](./COMPANION-SMOKE.md).

La suite automatizada cubre ahora la elegibilidad de memoria para respuestas incompletas/completadas y la selección del mensaje visible original en una continuación. Sigue pendiente validar el recorrido real de memoria en Electron con límite de tokens bajo y revisión del estado tras reinicio.

## Auditoría memoria/contexto — rev.ke

- Se comprobó localmente el perfil activo sin copiar contenido personal al repositorio. Se encontró una nota emocional duplicada y un hecho privilegiado largo; **no se editó ni borró ningún recuerdo**.
- `INTIMACY_*` deja de viajar por el bloque general de relación, por retrieval tipado y por anclas fijadas. La memoria original permanece en disco y la inyección específica sigue condicionada por `DecisionPacket`.
- El análisis de importación recorre fuentes anidadas (`settingsStore.userMemory` y `persistedSettings.data.userMemory`), normaliza duplicados/contradicciones y advierte hechos superiores a 1.200 caracteres. Es solo un aviso: no muestra el texto ni limpia datos.
- La revisión de consistencia existente sigue siendo una vista previa; la recolección idle continúa pausada. La limpieza del perfil activo requiere decisión explícita del usuario.
- Pruebas focalizadas de esta revisión: **50 aprobadas** en siete suites; una prueba de reglas de relación pasó por separado. No se ha repetido la suite completa ni el smoke Electron.

## Lectura documental — rev.kf

- El DOCX nuevo pasa a ingesta `read_and_remember` aun si es pequeño. Las peticiones explícitas de lectura capítulo por capítulo y una lectura progresiva ya activa siguen en modo progresivo.
- El chat recibe una sola instrucción de síntesis global. En segundo plano, el LLM puede refinar el resumen y las memorias MAP por capítulo con JSON validado; si la salida estructurada falla, no se corrompen los recuerdos existentes.
- Las preguntas posteriores recuperan índice y tramos relacionados desde memoria. Mencionar «el libro» o preguntar qué dice no consulta adjuntos históricos ni llama a extracción. La fuente se reabre con relectura/cita explícita o continuación; el texto completo ya presente en el adjunto evita otra extracción.
- Verificación: **21 pruebas focalizadas aprobadas** en tres suites y `npm run build` aprobado. `npm run typecheck` sigue fallando en diagnósticos de base fuera de este cambio; el smoke Electron queda pendiente.

## Suite automatizada — revisión 0.12.0-beta

- Los once checks de sistema antes llamados `*.test.ts` ahora usan `*.checks.ts`; siguen cargándose desde Ajustes, pero Vitest ya no los interpreta como suites vacías.
- Suite completa tras el cambio: **695 tests aprobados, 36 fallidos**; **139 archivos pasan y 22 fallan** (161 archivos). Desaparecieron los 11 errores de descubrimiento sin modificar la cantidad de fallos funcionales.
- Los 36 fallos abarcan orquestador, autocorrección/prompts, lectura y continuación documental, memoria/contexto, iniciativa, intimidad, proveedor/modelos, telemetría/búsqueda web e identidad de imagen. Requieren triage independiente; no se ocultan ni se declaran como aprobados.
- `npm run build` pasa. `npm run typecheck` sigue fallando por deuda de tipos en varias áreas; no se declara un typecheck global limpio. El gate inmediato es build + pruebas focalizadas; B1-F aún requiere smoke Electron manual.

## Memoria clasificada y referencias de origen — bloque actual

- Se eliminó el falso positivo que clasificaba cualquier mensaje menor de 12 caracteres como saludo. Saludos reales se reconocen por intención; «¿y la tuya?» recupera individualidad del asistente y «¿y la mía?» entra al dominio de preferencias del usuario.
- La recencia dejó de ser una constante. Los registros estructurados con fecha propia decaen según antigüedad; las listas heredadas sin fecha por elemento mantienen su fecha agregada como aproximación, no como fecha exacta de cada recuerdo.
- Las preferencias nuevas del usuario se guardan en `factEntries` con ID, categoría, fecha y referencia a la conversación si se conoce. Las preferencias nuevas del asistente conservan ID, fecha, conversación y mensaje de origen. Se mantiene la lista plana existente para compatibilidad/UI.
- Los episodios nuevos de cambio relacional, lectura documental, apodos y hitos íntimos guardan referencia a conversación; la lectura de documentos también conserva clave/fingerprint del documento cuando está disponible. Las referencias son metadatos: no se añade texto de chat al registro ni se inyectan IDs al prompt.
- No se modificó el perfil local ni se inventó origen para recuerdos legacy. Los recuerdos antiguos, metas/personas heredadas y notas sin evento identificable siguen sin referencia.
- **Pendiente:** añadir navegación de recuerdo a fuente en la UI; asociar más campos estructurados (metas, personas y cambios de corrección/olvido) a eventos de origen; ampliar la resolución de anáforas a más dominios/variantes; auditar con un snapshot reciente después de reiniciar la app.
- **Validación de este bloque:** 59 pruebas de siete suites focalizadas aprobadas. `companion-memory-b5-b6.test.ts`: 15/16 aprobadas; el único fallo fuera de este cambio es `repeated Gracias restart collapses once` (esperaba 1, obtuvo 2), pendiente de triage separado. `npm run build` y `git diff --check` aprobados. `npm run typecheck` sigue fallando por diagnósticos existentes en varias áreas (incluidos imports sin uso en módulos de memoria legacy y el contrato de `DEFAULT_CHARACTER` en `settings.ts`); no aparecen errores nuevos en los helpers de consulta/referencia ni en los escritores cableados. Los tres fallos conocidos de `test:manual-core` no se repitieron en este bloque.

## Recolección histórica de apodos — bloque aplicado

- Se confirmó que hay dos recorridos distintos: el arranque y el botón «Recuperar de chats» hacen un barrido determinista, acotado y centrado en apodos explícitos del asistente; el barrido de hechos generales del usuario sigue pausado y no se habilitó.
- Los apodos recuperados ahora conservan `preferredNameEntries` con referencia a la conversación de origen. Se mantiene la lista plana compatible con la UI y el prompt.
- Se corrigió la migración/reconciliación de `assistantMemory` para preservar tanto `preferredNameEntries` como `preferenceEntries`; antes podían perderse durante una escritura posterior o al resolver el espejo persistido.
- **Pendiente:** la UI aún no permite abrir la conversación origen; una referencia actual puede identificar la conversación, no necesariamente el mensaje exacto donde se expresó la preferencia. Antes de activar la recolección de hechos generales del usuario faltan citas por hecho, revisión y pruebas de no duplicación/conflicto.
- **Validación:** 74 pruebas focalizadas aprobadas en nueve suites de memoria; `npm run build` y `git diff --check` aprobados. `npm run typecheck` continúa fallando por diagnósticos globales de tipos en varias áreas; no se declara cerrado el gate de tipos.

## Revisor LLM de memoria del usuario — rev.kj

- Los turnos con modelo/proveedor ausente, chat ocupado, error del proveedor o readback no confirmado ya no se marcan como completados. Permanecen en una cola de sesión acotada a 40; cada respuesta completada puede reintentar un turno pendiente además del actual.
- Un cambio concurrente de memoria cancela esa revisión y la cierra como conflicto, para que una extracción vieja no restaure un recuerdo que pudo corregirse u olvidarse.
- El caller pasa el ID del mensaje del usuario como fuente y la respuesta del asistente anterior como contexto (nunca evidencia). La procedencia se valida en el readback cuando el merge crea `factEntries`.
- Se registran estados y recuentos, sin texto de conversación ni muestras; las escrituras confirmadas usan el log estructurado. La señal explícita de favoritos incluye fruta.
- **Validación:** 86 pruebas focalizadas aprobadas en 11 suites; build aprobado. El typecheck global continúa fallando por diagnósticos en varias áreas del proyecto.

## Reintentos durables del revisor — rev.kl

- Los fallos del revisor ya no dependen de que el usuario envíe otra respuesta: el runtime de `AppShell` revisa pendientes al iniciar y cada 30 segundos, procesando como máximo uno por ciclo cuando el chat está libre.
- La cola local, limitada a 40 registros, conserva solo ID de conversación, ID de mensaje del usuario y asistente, marca temporal, contador y SHA-256 del contenido semántico de memoria (excluye `updatedAt`/`lastRecalledAt`). No conserva textos ni respuestas propuestas.
- Antes de reintentar, busca los mensajes por ID (incluida rehidratación desde el spill de chats) y comprueba la huella de la memoria. Si se borró/cambió la fuente o cambió la memoria, elimina la tarea sin escribir; no puede resucitar un hecho corregido.
- Backoff exponencial desde 1 minuto hasta 1 hora, máximo 12 intentos y caducidad en 14 días. Los cambios de proveedor/modelo se detectan en el siguiente sondeo; no se guarda una captura de configuración.
- Si la plataforma no expone Web Crypto, no hay ID de mensaje, falla el almacenamiento o la cola está llena, la revisión actual aún puede ejecutarse, pero esa tarea no queda garantizada tras reiniciar.
- **Validación:** prueba de reinicio confirma que la cola no contiene texto y que la revisión se recupera por referencias; 87 pruebas focalizadas de memoria aprobadas en 11 suites, build y `git diff --check` aprobados. Typecheck global sigue bloqueado por diagnósticos existentes.
- **Pendiente de cierre:** smoke visual en Electron para confirmar reanudación real al arrancar con memoria y spill en disco; no se ha probado con proveedor local configurado en esta pasada.
