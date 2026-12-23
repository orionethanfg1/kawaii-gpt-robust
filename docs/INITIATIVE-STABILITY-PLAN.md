# Plan de estabilidad, personalidad y diagnóstico de iniciativas

**Estado:** persistencia I3 parcial; primer slice del autodiagnóstico I4 implementado; reparación guiada aún abierta.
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
| **I1 — Scheduler estable** | Evitar reintentos inmediatos en silencios, gates y respuestas vacías; backoff tras fallo; no sondear conversaciones inexistentes. | **Implementado.** Cooldown mínimo de 30 s, backoff de 30 s a 15 min y espera por intervalo tras `SILENCIO`; estado restaurado al remontar el renderer. | Reloj falso prueba que los timers vencidos no giran a 1,2 s y que ninguna respuesta vacía dispara llamadas consecutivas sin espera. |
| **I2 — Runtime y reloj coherentes** | Reutilizar modelo solo si su proveedor previo es local; no enviar un modelo cloud a Ollama/LM Studio; incluir una sola capa temporal en el turno y calcular franja en la misma zona horaria que el reloj. | **Implementado en esta pasada.** | Tests de proveedor permitido, timezone y revisión del ensamblado del prompt; build. |
| **I3 — Estado durable** | Persistir `lastEvaluatedAt`, próxima evaluación, backoff, dedupe y límite diario en estado versionado; recuperar con expiración tras reinicio y no crear doble envío. | **Implementado parcialmente (rev.kh).** Archivo privado en `userData`, validación de versión, escritura temporal/rename, revisión CAS, leases antes del LLM, clave idempotente en el mensaje y reconciliación al reiniciar. | Falta prueba de reinicio Electron/Windows y de carreras reales; no incluye ejecución mientras la app está cerrada ni garantía absoluta si falla la persistencia del historial. |
| **I4 — Autodiagnóstico de iniciativa** | Interpretar los eventos locales con reglas deterministas: ciclo sin timer, gate, silencio elegido, salida vacía, proveedor/endpoint caído, backoff y envío. Mostrar evidencia y siguiente paso; el LLM puede resumir el diagnóstico. | **Primer slice implementado (rev.ki).** Ajustes → Tester analiza hasta 250 eventos locales; lectura acotada con lista permitida, causas deterministas y sin LLM. | Tests sintéticos cubren los casos principales y privacidad; faltan validar logs reales de LM Studio/Ollama, mejorar correlación causal y smoke de UI Electron. |
| **I5 — Reparación guiada** | El LLM propone arreglo reversible y acotado (p. ej., seleccionar runtime/modelo existente o reactivar iniciativa); el host valida precondiciones y pide confirmación antes de aplicar. | **Pendiente y deliberadamente no autónomo.** | Sin comandos libres ni edición de código/archivos, instalaciones, borrados o cambios de seguridad; aprobación explícita, diff/preview, registro y rollback. |

## Backoff y límites actuales

- Cooldown mínimo de evaluación: **30 s**; los chequeos breves mientras el chat está ocupado solo consultan estado y no llaman al LLM.
- Fallo, proveedor sin respuesta, salida vacía o falta de modelo: **30 s, 60 s, 120 s… hasta 15 min**. Un cambio de configuración reinicia el contador.
- `SILENCIO` del LLM: la próxima decisión no ocurre antes del intervalo de personalidad/modo configurado; no se convierte en fallo ni se fuerza una segunda redacción.
- Sin conversación activa o con conversación vacía: el timer termina; el siguiente evento de chat/conversación lo reactiva.
- Cooldown, backoff, límite diario local y último envío se guardan en `userData/initiative-scheduler-v1.json`, separados de memoria, historial y backups. Antes del LLM se persiste un lease con ID; el mensaje guarda ese ID y fuerza el flush del chat antes de confirmar el envío. Tras un reinicio, un mensaje coincidente se reconcilia; un lease vivo espera a expirar y uno vencido entra en backoff.
- El almacenamiento falla cerrado: si no se puede leer o escribir estado, no se inicia otra generación; el fallo queda en `local-runtime.jsonl` y consola. El scheduler sigue dependiendo de que la ventana de chat esté montada y no se ejecuta con la app cerrada. La prueba real de ciclo de vida Electron/Windows continúa pendiente; el protocolo no se describe como exactly-once absoluto.

## Diagnóstico local

El registro está en `%APPDATA%\<nombre de la app>\diagnostics\local-runtime.jsonl` (ruta de usuario de Electron; Ajustes → Diagnósticos muestra la ubicación). Los eventos son JSONL rotado, limitado y sin contenido de conversación.

Al investigar, correlacionar por `at`:

- `timer-scheduled` → `timer-fired`: el ciclo sí estaba armado.
- `blocked` / `gate-blocked`: razón de elegibilidad (`no-active-conversation`, `chat-busy`, `quiet-hours`, etc.).
- `llm-chose-silence`: decisión válida del modelo; no es error.
- `llm-decision-empty`, `llm-returned-no-message` o `initiative-not-sent`: salida vacía/filtrada; revisar razón, no copiar prompt.
- `initiative-retry-backoff`: espera aplicada tras fallo, con `reason` y `delayMs`.
- `scheduler-state-load-failed` / `scheduler-state-persist-failed`: el estado durable no se pudo leer o guardar; el scheduler se detiene por seguridad.
- `pending-attempt-reconciled`: al recuperar, indica `message-found`, `lease-active` o `lease-expired`, sin guardar texto del mensaje.
- En Ajustes → Tester, **Autodiagnóstico de iniciativas** correlaciona el último evento del scheduler con fallos recientes del runtime, muestra evidencia mínima y recomienda un siguiente paso. No declara que una petición local pertenezca a iniciativa si no hay ID de correlación.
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
9. En Ajustes → Tester, ejecutar **Autodiagnóstico de iniciativas** tras un ciclo normal, un `SILENCIO` y un proveedor local desconectado. Debe explicar cada caso a partir de eventos recientes, citar evidencia y no confundir un fallo local genérico con un fallo atribuido con certeza a la iniciativa.
10. Probar sin eventos y con historial truncado/inválido: debe indicarlo explícitamente, no inventar una causa ni mostrar contenido de conversación. Confirmar que el análisis no activa modelos ni aplica reparaciones.

Registrar resultado `PASS`/`FAIL`/`BLOCKED` y revisión/modelo. No pegar conversaciones ni archivos completos en issues o commits.
