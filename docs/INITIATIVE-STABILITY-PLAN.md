# Plan de estabilidad, personalidad y diagnóstico de iniciativas

**Estado:** primera pasada implementada; scheduler durable y diagnóstico asistido aún abiertos.  
**Actualizado:** 2026-12-23.  
**Alcance canónico:** iniciativa conversacional del companion, no acciones automáticas ni agenda del sistema operativo.

## Contrato de producto

1. **La personalidad decide si hablar.** Personalidad, estilo, rol y relación definen el tono y la voluntad de iniciar. El código aplica permisos, actividad, quiet hours, snooze, límites y cooldown; no reemplaza la decisión del modelo por una plantilla genérica.
2. **Silencio explícito es un resultado correcto.** `SILENCIO` exacto significa que el modelo eligió no hablar. El timer respeta al menos el intervalo configurado antes de pedir otra evaluación.
3. **Una respuesta visible no se pierde por el formato.** Se aceptan respuestas naturales sin `MENSAJE:` y también las que conservan esa etiqueta. No se requiere un mínimo artificial de caracteres. Solo se excluyen contenido vacío y residuos inequívocos de prompt/análisis.
4. **Razonamiento no es una burbuja.** `reasoning`/`reasoning_content` no se usa como texto visible si el canal `content` está vacío.
5. **No se envían plantillas sin redacción LLM.** Las propuestas internas de una intención (por ejemplo, cumpleaños o guardarropa) deben pasar por composición del modelo; si no hay modelo local disponible, no se envía el borrador.
6. **Errores no generan un loop.** Una evaluación negativa aplica un mínimo de espera; fallos o respuestas vacías usan backoff exponencial acotado. Sin conversación activa/vacía no se mantiene un sondeo periódico.
7. **La evidencia de diagnóstico no contiene conversaciones.** Los eventos guardan resultado, proveedor, modelo, ruta/endpoint, estado, duración, demora y una razón enumerada; no prompts, respuestas ni cuerpos HTTP.

## Fases y gates

| Fase | Objetivo | Estado | Gate |
|---|---|---|---|
| **I0 — Respuesta/persona** | Alinear el prompt con la personalidad; aceptar texto natural corto; respetar silencio solo cuando el modelo lo expresa; no mostrar reasoning ni perder respuestas por etiqueta/longitud. | **Implementado en esta pasada.** | Pruebas de parser y transporte: texto breve, etiqueta opcional, silencio explícito, meta-residuo y reasoning sin `content`. |
| **I1 — Scheduler estable** | Evitar reintentos inmediatos en silencios, gates y respuestas vacías; backoff tras fallo; no sondear conversaciones inexistentes. | **Implementado en esta pasada; persistencia pendiente.** Cooldown mínimo de 30 s, backoff de 30 s a 15 min y espera por intervalo tras `SILENCIO`. | Reloj falso prueba que los timers vencidos no giran a 1,2 s y que ninguna respuesta vacía dispara llamadas consecutivas sin espera. |
| **I2 — Runtime y reloj coherentes** | Reutilizar modelo solo si su proveedor previo es local; no enviar un modelo cloud a Ollama/LM Studio; incluir una sola capa temporal en el turno y calcular franja en la misma zona horaria que el reloj. | **Implementado en esta pasada.** | Tests de proveedor permitido, timezone y revisión del ensamblado del prompt; build. |
| **I3 — Estado durable** | Persistir `lastEvaluatedAt`, próxima evaluación, backoff, dedupe y límite diario en estado versionado; recuperar con expiración tras reinicio y no crear doble envío. | **Pendiente; enlazado a B6.** | Prueba de reinicio Electron/Windows, idempotency key, horario local/DST y cancelación/snooze. |
| **I4 — Autodiagnóstico de iniciativa** | Interpretar los eventos locales con reglas deterministas: ciclo sin timer, gate, silencio elegido, salida vacía, proveedor/endpoint caído, backoff y envío. Mostrar evidencia y siguiente paso; el LLM puede resumir el diagnóstico. | **Pendiente.** La app ya conserva eventos técnicos privados y de iniciativa en `diagnostics/local-runtime.jsonl`. | Casos sintéticos reproducibles; informe no expone mensajes privados y atribuye cada conclusión a eventos concretos. |
| **I5 — Reparación guiada** | El LLM propone arreglo reversible y acotado (p. ej., seleccionar runtime/modelo existente o reactivar iniciativa); el host valida precondiciones y pide confirmación antes de aplicar. | **Pendiente y deliberadamente no autónomo.** | Sin comandos libres ni edición de código/archivos, instalaciones, borrados o cambios de seguridad; aprobación explícita, diff/preview, registro y rollback. |

## Backoff y límites actuales

- Cooldown mínimo de evaluación: **30 s**; los chequeos breves mientras el chat está ocupado solo consultan estado y no llaman al LLM.
- Fallo, proveedor sin respuesta, salida vacía o falta de modelo: **30 s, 60 s, 120 s… hasta 15 min**. Un cambio de configuración reinicia el contador.
- `SILENCIO` del LLM: la próxima decisión no ocurre antes del intervalo de personalidad/modo configurado; no se convierte en fallo ni se fuerza una segunda redacción.
- Sin conversación activa o con conversación vacía: el timer termina; el siguiente evento de chat/conversación lo reactiva.
- El estado de cooldown/backoff sigue siendo de la vida del renderer. El reinicio puede iniciar una evaluación nueva; la persistencia y recuperación exactamente-una-vez pertenecen a I3/B6.

## Diagnóstico local

El registro está en `%APPDATA%\<nombre de la app>\diagnostics\local-runtime.jsonl` (ruta de usuario de Electron; Ajustes → Diagnósticos muestra la ubicación). Los eventos son JSONL rotado, limitado y sin contenido de conversación.

Al investigar, correlacionar por `at`:

- `timer-scheduled` → `timer-fired`: el ciclo sí estaba armado.
- `blocked` / `gate-blocked`: razón de elegibilidad (`no-active-conversation`, `chat-busy`, `quiet-hours`, etc.).
- `llm-chose-silence`: decisión válida del modelo; no es error.
- `llm-decision-empty`, `llm-returned-no-message` o `initiative-not-sent`: salida vacía/filtrada; revisar razón, no copiar prompt.
- `initiative-retry-backoff`: espera aplicada tras fallo, con `reason` y `delayMs`.
- `source=provider`, `request-failed`: proveedor, endpoint, HTTP/error y duración; ayuda a distinguir modelo/endpoint equivocado de silencio.
- `initiative-sent`: respuesta generada y entregada; no guarda el texto.

No enviar logs completos sin revisar. Compartir solo los eventos relevantes, tiempos, modelos/endpoints locales y códigos de error; ocultar nombres de usuario, rutas personales y cualquier dato añadido por extensiones.

## Protocolo de reparación segura

El primer diagnóstico será determinista y citará los eventos que lo sustentan. El LLM podrá explicar el resultado y proponer una acción de allowlist. El host —nunca el prompt— valida que sea una acción permitida, muestra alcance/efecto y solicita confirmación. No se reparan automáticamente fallos de código, no se editan los logs y no se cambia memoria conversacional para “arreglar” el scheduler.

## Prueba manual resumida

1. Con modelo local disponible, habilitar iniciativas y esperar el intervalo. Verificar respuesta natural breve sin etiqueta obligatoria.
2. Repetir con una personalidad distinta y confirmar que varían estilo/voluntad, no que aparezca una frase fija.
3. Probar `SILENCIO`: no debe llegar una burbuja ni otra evaluación inmediata.
4. Desconectar el runtime o seleccionar un modelo inexistente: observar backoff creciente; ninguna repetición de peticiones cada 1,2 s.
5. Cambiar a una conversación atendida por cloud sin modelo local explícito: no debe enviarse su ID cloud al endpoint local.
6. Sin conversación activa/vacía, confirmar que no hay sondeo continuo; abrir/seleccionar conversación debe reactivar el ciclo.
7. Revisar `local-runtime.jsonl`: confirmar razón/estado/duración/backoff y ausencia de prompt, respuesta y cuerpo HTTP.
8. Desactivar la iniciativa; esperar más que un intervalo y confirmar que no vuelve a enviar.

Registrar resultado `PASS`/`FAIL`/`BLOCKED` y revisión/modelo. No pegar conversaciones ni archivos completos en issues o commits.
