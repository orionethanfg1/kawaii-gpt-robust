# Capas de memoria (inyección al modelo)

## Visibles en Ajustes (usuario)

| Capa | Dónde vive | Cómo llega al LLM |
|------|------------|-------------------|
| Nombre / apodos / vínculo | `userMemory` | `buildSelectiveUserMemoryPrompt` → system |
| Gustos / favoritos / metas / personas | `userMemory` | Selectivo según el texto del turno |
| Anclas (facts pinned) | `userMemory.factEntries` | Siempre (pocas) |
| Apariencia del **usuario** | `userMemory.appearanceNotes` | Selectivo + `[APARIENCIA_USUARIO]` en el turno |
| Escenas avatar usadas | `userMemory.avatarScenes` | `[ESCENAS_AVATAR]` en el turno |
| Instrucciones permanentes | `userMemory.standingInstructions` | Bloque aparte en el turno |

Las preferencias nuevas guardan metadatos estructurados (`id`, categoría, fecha y referencia de conversación cuando se conoce); la prosa de origen no se duplica. Las listas antiguas siguen siendo válidas y no reciben una procedencia inventada.

## Personaje (asistente)

| Capa | Dónde | Inyección |
|------|-------|-----------|
| Personalidad / estilo / tagline | `settings.character` + disco `identity/character-visual.json` | `buildCharacterSystemPrompt` |
| **Descripción visual** | `character.visualDescription` + **disco** | System del personaje + prompts de imagen (DNA) |
| Cara FaceID | `facePrimaryUrl` / guardarropa | Solo generación de imagen |
| Galería / outfit | `visualGallery` | Imagen (estilo, no cara) |

**Importante:** borrar la descripción en la UI debe marcar `visualCleared` en disco. Si no, al reiniciar `restoreCharacterIdentityIfNeeded` la **vuelve a poner**.

## Ocultas / no listadas como “memoria”

| Capa | Prefijo / sitio | Notas |
|------|-----------------|-------|
| Lectura de documentos | `DOC_READ` / `DOC_INDEX` en facts | Solo si el turno habla del libro |
| Intimidad | `INTIMACY_*` en facts | Excluida de retrieval y anclas genéricas; solo la capa íntima gateada por `DecisionPacket` puede inyectarla. Se conserva íntegra en almacenamiento. |
| Continuidad de relación | `buildRelationshipContinuityBlock` | System extra |
| Core header (nombres) | `buildCoreMemoryHeader` | System |
| Pronombres | `buildPronounSystemHint` | System |
| Memoria del asistente | `assistantMemory.growthNotes` | Core header |
| Nicknames aceptados | `relationshipState.acceptedNicknames` | Core header |
| Estado de escena | `scenePhase` / intimacy | Chips + system de escena |
| Resumen de chat | heurístico / rolling | Contexto de historial, no “facts” |
| Clima / hora | settings weather + time layer | Solo si el turno lo pide |

Las nuevas preferencias del personaje pueden guardar referencia a la conversación y al mensaje del asistente que las originó; los apodos rescatados del historial guardan al menos la conversación fuente. Los episodios documentales conservan el ID de conversación, clave del documento y fingerprint disponible. Estas referencias son metadatos internos: no se inyectan al prompt ni contienen el texto completo del chat o la ruta del archivo.

## Recuperación y referencias

- Los saludos se reconocen por expresiones concretas, no por longitud. Una consulta breve como «¿y la tuya?» se clasifica como pregunta sobre la individualidad del asistente; «¿y la mía?» busca preferencias del usuario.
- Para «¿y la mía?», el retrieval usa solo los últimos mensajes locales como señal temporal para desambiguar la categoría (por ejemplo, fruta/color); ese texto no se guarda dentro del recuerdo ni se copia al prompt.
- El ranking usa decaimiento de recencia con fechas por registro cuando existen. Para listas heredadas sin fecha individual, la fecha agregada de la memoria es solo una aproximación.
- Las referencias de origen son opcionales. Un recuerdo legado sin fuente permanece sin referencia; no se reconstruye una cita a partir de texto o posiciones de lista.
- Al iniciar y desde «Recuperar de chats», el barrido determinista recorre una ventana acotada de conversaciones abiertas para rescatar apodos explícitos del asistente. Cada apodo recuperado conserva una referencia a la conversación; no copia el transcript ni activa extracción general de hechos del usuario.
- La recolección histórica de hechos de usuario permanece pausada hasta contar con procedencia por hecho, revisión segura e idempotencia. La revisión de consistencia idle tampoco escribe recuerdos.
- La migración y reconciliación de `assistantMemory` preservan los registros estructurados (`preferenceEntries` y `preferredNameEntries`) para que una escritura posterior no borre la procedencia.
- El revisor LLM del usuario conserva fallos transitorios en una cola local acotada que sobrevive reinicios usando solo IDs de mensaje y conversación, tiempos, intentos y una huella SHA-256 del contenido semántico de memoria (no de timestamps de actividad). El texto se recupera del chat ya guardado; no se copia a la cola.
- Un runtime reanuda como máximo una revisión vencida cada 30 s si el chat está libre; usa backoff, tope de intentos y expiración. Compara la huella antes de continuar y descarta cambios concurrentes o fuentes ausentes; no restaura recuerdos corregidos.
- Las revisiones conservan referencia al mensaje del usuario y dan la respuesta anterior del asistente solo como contexto. Diagnóstico limitado a estados y recuentos, sin texto ni muestras. Si no hay Web Crypto, identificador de fuente o almacenamiento, no se garantiza reanudación tras reiniciar.
- La UI todavía no ofrece navegación desde cada recuerdo hasta su conversación/documento de origen.

## Revisión y límites de contexto

- Los snapshots se analizan recursivamente, también bajo `settingsStore.userMemory` y `persistedSettings.data.userMemory`.
- Duplicados y contradicciones se comparan con normalización; facts de más de 1.200 caracteres generan un aviso de revisión. El reporte no incluye el texto de los recuerdos.
- El análisis y la consistencia son vistas previas: no borran ni reescriben el perfil. La importación solo aplica tras confirmación explícita.
- El máximo de almacenamiento de `INTIMACY_FIRST` no es un presupuesto de prompt: un hecho largo no se incluye en mensajes normales; la capa íntima decide cuándo recuperarlo.

## Visión

- **Usuario:** notas de apariencia (texto), no VLM continuo por turno.
- **Personaje:** “Regenerar descripción” (VLM) escribe `visualDescription` y disco; puede **sobrescribir** una ficha manual si no se desactiva.
- **Imagen FaceID:** referencia canónica de foto, no la prosa visual.
