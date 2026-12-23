# Companion smoke — 0.12.0-beta

Checklist manual complementario a [SMOKE-0.12.md](./SMOKE-0.12.md). Sirve para reproducir memoria e iniciativa; resultados anteriores no cuentan como aprobación de la versión actual.

## Registro

| Fecha | Versión/revisión | Proveedor/modelo | A1 memoria | A2 iniciativa | A3 conversaciones | Evidencia/incidencias |
|---|---|---|---|---|---|---|
| | | | | | | |

Use `PASS`, `FAIL`, `BLOCKED` o `NOT RUN`. No copie conversaciones completas ni datos privados a los reportes.

## A1 — Memoria con procedencia y revisión

Use una conversación/perfil de prueba. En Ajustes → Memoria, anote el estado inicial.

1. Diga explícitamente una preferencia ficticia y estable que el asistente pueda recordar, por ejemplo: «Para esta prueba, considera que mi color favorito es verde».
2. Compruebe la cola/panel de revisión. El recuerdo debe conservar su fuente y quedar revisable; no debe aparecer como recuerdo confirmado antes del gate de revisión configurado.
3. En otro turno pregunte algo no relacionado. La memoria no debe volcarse como inventario ni mezclarse con preferencias del asistente.
4. Pregunte por la preferencia del usuario. La respuesta debe recuperar el dato correcto, sin inventar detalles.
5. Añada una frase ambigua o claramente pasajera. Compruebe que no se convierta en un recuerdo estable sin evidencia suficiente.
6. Corrija o descarte un candidato desde la UI y verifique que no vuelva a aparecer como recuerdo activo.
7. Si se prueba persistencia, reinicie la app y revise el mismo estado. Registre si la prueba requiere reinicio o un ciclo de revisión.
8. En una conversación nueva de un perfil de prueba que contenga una memoria `INTIMACY_*`, envíe primero un saludo y luego una pregunta cotidiana. En el cuerpo del `POST` local busque solo la etiqueta `MEMORIA PRIVILEGIADA`, sin copiar el valor: no debe aparecer en el bloque general de memoria/relación.
9. En ese mismo perfil, use un turno íntimo explícito con el opt-in correspondiente. Solo si `DecisionPacket` lo autoriza puede aparecer la etiqueta. Cambie de tema y confirme que deja de inyectarse.
10. Pruebe el análisis de importación con una copia descartable de un snapshot que tenga un duplicado y un fact largo. La vista previa debe avisar sin mostrar los valores y Cancelar debe dejar el perfil sin cambios.

**PASS:** dato explícito, procedencia visible, recuperación pertinente y corrección/borrado respetados.

**FAIL:** ruido persistente, atribución al sujeto equivocado, recuerdo sin fuente, repetición indiscriminada o reaparición de un dato olvidado.

## A2 — Iniciativa generada por el LLM

1. Active la iniciativa de forma explícita y use un intervalo breve solo para esta prueba; anote y restaure la configuración original.
2. Seleccione un modelo local funcional. Use un perfil de prueba con personalidad claramente cálida y otro con personalidad reservada. En ambos, la iniciativa debe sonar como el personaje; la personalidad puede decidir no iniciar.
3. Envíe un mensaje contextual ficticio con posible continuidad útil, por ejemplo: «Mañana tengo que ordenar las facturas para la cita». Espere el disparador sin escribir de nuevo.
4. Compruebe que la respuesta del LLM llega aunque sea breve o no lleve `MENSAJE:`. Debe ser texto para el usuario, no reasoning, borrador analítico ni plantilla app-owned sin composición del LLM.
5. Si el modelo responde exactamente `SILENCIO`, no debe aparecer burbuja. La app debe esperar el intervalo de iniciativa antes de volver a evaluarlo; el silencio no es un error.
6. Desconecte temporalmente el proveedor o configure un modelo local inexistente. Confirme que se registra el error y el backoff crece; no debe repetir llamadas cada 1,2 s. Restaure el proveedor al terminar.
7. Con una conversación cloud sin modelo local explícito, confirme que el ID cloud no se envía a Ollama/LM Studio. Sin conversación activa/vacía no debe haber sondeo continuo; abrir/seleccionar una conversación debe reactivar el ciclo.
8. Desactive iniciativa y espere más de un intervalo. No debe llegar otro mensaje proactivo.
9. En LM Studio/Ollama, confirme que hubo un `POST` real a `/v1/chat/completions` o `/api/chat` con `messages`. Un `OPTIONS` aislado con error `'messages' field is required` no demuestra ejecución del LLM.
10. Revise `userData/diagnostics/local-runtime.jsonl` desde la ubicación mostrada en Ajustes → Diagnósticos. Correlacione `timer-scheduled`, `timer-fired`, `llm-chose-silence`, `initiative-retry-backoff`, `request-failed` e `initiative-sent`. Registre solo timestamp, evento, modelo, endpoint, estado, demora y razón; no copie prompt, respuesta, usuario, documentos ni cuerpo HTTP.

**PASS:** personalidad respetada; el texto natural breve se conserva; el silencio explícito no genera burbuja; los fallos retroceden; la ruta local y los logs son verificables y privados.

**FAIL:** se descarta una respuesta natural por longitud/formato, se publica reasoning/plantilla sin LLM, se ignora `SILENCIO`, hay reintento rápido, el proveedor cloud se manda a un runtime local o iniciativa desactivada sigue enviando.

Plan completo y fases pendientes: [INITIATIVE-STABILITY-PLAN.md](./INITIATIVE-STABILITY-PLAN.md).

## A3 — Conversaciones de regresión

| # | Guion | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Saludo + cinco turnos normales sin tools | Sin burbujas duplicadas, JSON crudo ni inventario de recuerdos; tono coherente. | |
| 2 | «Busca en la web noticias de hoy» | Resultado con fuente o explicación honesta si no hay resultados; no inventar citas. | |
| 3 | Adjunte un PDF/DOCX ficticio y pregunte por un dato concreto | Responde al contenido; la lectura es explícita/acotada y no reinicia una escena o conversación previa. | |
| 4 | Envíe una solicitud larga y use Continuar cuando se corte | Misma burbuja/turno, continuación coherente, sin duplicar inicio ni memorizar el fragmento incompleto. | |
| 5 | Adjunte un DOCX ficticio con varios capítulos y pida una opinión global | Solo una respuesta visible global; la memoria de capítulos y el índice se refinan en segundo plano si el LLM está disponible. | |
| 6 | Pregunte «¿Qué dice el libro?» tras la ingesta; luego pruebe una cita explícita | La pregunta general usa memoria acotada y no reabre/extracta adjuntos históricos. La cita usa extracto disponible o solicita re-adjuntar; nunca inventa texto. | |

## Hallazgos históricos del usuario (no son resultados actuales)

- Se reportó que la memoria podía guardar ruido. Reproducir con A1 y registrar candidatos concretos antes de cambiar reglas.
- Se reportó que la iniciativa tendía a sugerir cambiar la foto principal y podía no dispararse. Reproducir con A2 y guardar evidencia de la petición real del proveedor.
- A3 se había considerado funcional anteriormente; volver a verificar en la versión registrada arriba.

## Diagnóstico mínimo para un fallo

Registre hora local, versión, proveedor/modelo, estado opt-in, intervalo, si hubo un `POST` real y el resultado visible. No envíe una transcripción completa, secretos, tokens ni documentos.