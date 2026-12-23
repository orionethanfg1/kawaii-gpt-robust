# Estado del proyecto

| Campo | Valor |
|-------|--------|
| Versión | **0.12.0-beta** |
| Revisión | **rev.kg** |
| Fuente de verdad del objetivo persistente | `docs/PERSISTENT-JARVIS-ROADMAP.md` |
| Fecha de esta nota | 2026-12-23 |

## Gates memoria (M)

| Gate | Estado |
|------|--------|
| M0 snapshot export/import + confirm | **Cerrado** (rev.ke: análisis recursivo/anónimo) |
| M1 pure (write-gate, forgotten, harness reinicio) | **Cerrado** (rev.ke conserva `updatedAt` al migrar; E2E Electron real **abierto**) |
| M2 pure + corpus + review queue/UI | **Cerrado** (ampliar corpus sigue siendo mejora continua) |
| M3 retrieval tipado + cableado orquestador | **Cerrado** (rev.jo pure, **rev.jv** wire) |
| M4 goals durables + iniciativa por objetivo | **Abierto** |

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
| Iniciativas | **rev.kg:** parser conserva salida natural breve, reasoning separado, silencio de personalidad/backoff, selección de modelo local y contexto temporal sin duplicado; persistencia, autodiagnóstico UI y reparación guiada siguen abiertos |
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

## Iniciativas y autodiagnóstico — rev.kg

- La personalidad/relación decide hablar o callar. `SILENCIO` explícito se respeta por el intervalo; las respuestas naturales, incluso breves y sin etiqueta, no se pierden por el parser.
- El canal de razonamiento ya no se usa como texto visible. Borradores locales de propuestas no se envían si falta composición del LLM.
- El scheduler aplica cooldown mínimo y backoff exponencial limitado ante salidas vacías/fallos; sin conversación activa/vacía termina el timer. La persistencia entre reinicios sigue en B6.
- Se unificó el bloque temporal del turno y la franja del día usa la zona horaria del bloque.
- La app ya guarda eventos técnicos locales sin prompts ni cuerpos HTTP en `diagnostics/local-runtime.jsonl`; el análisis determinista del log y reparación aprobada por el usuario son siguientes fases, no se declaran implementados.
- Validación de esta pasada: **41 pruebas focalizadas aprobadas**, `npm run build` aprobado; `npm run typecheck` sigue fallando por diagnósticos globales preexistentes en varias áreas y un límite de alias/proyecto. No quedan diagnósticos de TypeScript en `useConversationInitiative`, `initiative.ts` ni `local-time-context.ts`.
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
