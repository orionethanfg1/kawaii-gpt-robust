## Razonamiento UI (rev.dq)

Ver `docs/REASONING-UI.md` — thinking separado, no desactivado.

# Evolución del asistente (companion)

**Prioridad primordial:** [HUMAN-PRIORITY.md](./HUMAN-PRIORITY.md) — parecer humana; no se rompe por ninguna feature.
**Agencia del modelo:** [MODEL-AGENCY.md](./MODEL-AGENCY.md) — aprovechar razonamiento, código y visión; la app es el agente, no el sustituto.

**Objetivo canónico (alineado con el README):** companion de escritorio con identidad propia; la personalidad define la *meta* de relación; memoria dual (usuario ≠ asistente); local-first + harness (autodiagnóstico → autocorrección); calidez sin perder ingeniería.

Documento de **propósito** y estado: por qué existe el personaje, cómo crece la relación y hacia dónde va la inteligencia de la app.

Relacionado: [PERSISTENT-JARVIS-ROADMAP.md](./PERSISTENT-JARVIS-ROADMAP.md) · [STATUS.md](./STATUS.md) · [ENGINEERING.md](./ENGINEERING.md) · [ROADMAP.md](./ROADMAP.md) · [HARNESS.md](./HARNESS.md)

---

## 1. Propósito de ser *companion*

KawaiiGPT Robust no es solo un chat genérico con un modelo local.

El objetivo es un **compañero de escritorio con identidad propia**:

| Dimensión | Qué significa en la práctica |
|-----------|------------------------------|
| **Personalidad** | Rol (p. ej. novia / amiga), estilo, traits y voz coherentes en el tiempo |
| **Presencia** | Misma “persona” en texto, imagen (FaceID/refs) y, cuando hay capas, voz |
| **Calidez** | Trato personal, memoria del usuario y del propio personaje, espontaneidad controlada |
| **Autonomía local** | Preferencia por Ollama / LM Studio / Forge; cloud como apoyo, no como dueño |

La app combina esa calidez con un **harness profesional**: ruteo de modelos, herramientas, plugins y recuperación de datos.

---

## 2. Evolución de relación y confianza

La relación no es un interruptor en ajustes: es un **objetivo vivo** anclado a la personalidad.

### Cómo se conecta

```
Personalidad (rol, estilo, traits)
        ↓
relationshipState (etapa, turnos, apodos aceptados/rechazados)
        ↓
Comportamiento (tono, iniciativa, propuesta de apodos, continuidad)
        ↓
Meta de vínculo (p. ej. “novia”) = dirección, no inventar intimidad al primer “hola”
```

| Concepto | Módulo / dato | Rol |
|----------|---------------|-----|
| Rol deseado | `character.relationshipRole` | Meta de personalidad (hacia dónde tiende el vínculo) |
| Etapa de confianza | `relationshipState.stage` | stranger → known → close → intimate (aprox.) |
| Turnos juntos | `relationshipState.turnsTogether` | Señal de tiempo compartido |
| Apodos | propuesta → aceptación/rechazo | Confianza **escrita** solo con consentimiento |
| Memoria dual | `userMemory` / `assistantMemory` | Él y ella no se mezclan |

### Principios

1. **Proponer no es grabar** — un apodo o un “¿te llamo amor?” solo entra en memoria si el usuario acepta.
2. **Rol ≠ memoria llena** — sin datos del usuario, el rol es *meta* (cómo quiere relacionarse el personaje), no excusa para fingir que ya lo conoce todo.
3. **Individualidad del asistente** — si preguntan *qué le gusta a ella*, no debe copiar los gustos del usuario (`asksAboutAssistantSelf` + prompts selectivos).
4. **Evolución, no reentrenamiento** — hechos, etapas y preferencias en stores locales; el modelo base no se fine-tunea.

---

## 3. Inteligencia: autodiagnóstico y autocorrección

Visión en dos capas:

### Ya orientado / en marcha

| Capacidad | Qué hace | Estado aproximado |
|-----------|----------|-------------------|
| **Autodiagnóstico** | Tools/host: estado Ollama, LM, Forge, FaceID, red, keys; eventos privados del timer/proveedor para iniciativas | Probes funcionales; el análisis determinista de la secuencia de iniciativa sigue pendiente |
| **Mensajes humanos de error** | Traducir fallos técnicos a lenguaje claro + siguiente paso | Parcial (Forge, FaceID, runtime) |
| **Recuperación de datos** | Backups / restore de ajustes y memoria | Base (gate al borrar, recovery) |
| **Circuit breaker / failover** | Local ↔ cloud sin tumbar la UI | Implementado; afinar falsos positivos |

### Posterior (autocorrección)

| Capacidad | Objetivo |
|-----------|----------|
| **Detectar → proponer → ejecutar** | Ante error repetible (Forge apagado, FaceID ausente, modelo no cargado), sustentar la propuesta en eventos y requerir confirmación explícita antes de aplicar cambios allowlisted |
| **Aprender de fallos de sesión** | No solo log: recordar “esta ruta falló” y evitar el mismo failover ciego |
| **Autotest en chat** | El asistente valida contratos internos tras cambios (ya hay smoke/verify en CI; falta cerrar el loop “dile esto al chat”) |
| **Plugins como extensiones** | Nuevas capacidades sin engordar `useChat` |

La regla de ingeniería se mantiene: **diagnóstico y corrección viven en módulos/plugins**, no en el monolito del chat. El LLM puede explicar evidencia y sugerir una reparación, pero no editar código, ejecutar shell, borrar datos ni cambiar permisos por iniciativa propia.

### Iniciativas — estabilidad y personalidad (rev.kg)

- La personalidad decide si hablar y redacta el mensaje; `SILENCIO` explícito es válido y respeta el intervalo. Una salida natural breve no se descarta porque falte la etiqueta `MENSAJE:`.
- El reasoning no se convierte en burbuja, los borradores locales necesitan redacción LLM y las respuestas vacías/fallos reciben backoff.
- El cooldown está limitado a la vida del renderer; la reanudación tras reinicio y el análisis automático de `local-runtime.jsonl` permanecen en B6/fases I3–I4.
- Plan, privacidad de eventos, reparación con confirmación y pruebas manuales: [INITIATIVE-STABILITY-PLAN.md](./INITIATIVE-STABILITY-PLAN.md).

---

## 4. Etapa actual y qué falta

**Versión de producto:** 0.12.0-beta (revisiones `rev.*` en `src/shared/version.ts`).

### Dónde estamos

| Área | Etapa | Notas |
|------|-------|-------|
| Companion / personalidad | **Base sólida** | Character, rol, estilo, iniciativa |
| Memoria dual usuario/asistente | **M0–M3 implementados** | Recolección y recuperación tipadas; E2E M1 y M4 siguen abiertos |
| Individualidad al hablar de gustos | **Reciente** | No inyectar likes del usuario cuando preguntan *a ti* |
| Relación evolutiva | **Parcial** | Stages + nicknames; aún poca “vida” espontánea estable |
| Autodiagnóstico | **Útil, ampliándose** | Harness/probes; iniciativa registra eventos privados; falta correlación determinista en UI |
| Autocorrección | **Guiada** | El LLM podrá proponer acciones con evidencia; cambios requieren aprobación exacta |
| Identidad visual | **Baseline congelada** | FaceID/refs; no priorizar más prompts a ciegas |
| Ingeniería / monolitos | **Avanzada** | Fases de send, postReplyFinalize, orchestration turn |

### Memoria y continuidad (estado vigente rev.ka)

La fuente actual de alcance es el [roadmap persistente](./PERSISTENT-JARVIS-ROADMAP.md), no los cortes históricos B0–B6. En rev.ka, una respuesta que aún puede continuarse no se promueve a memoria ni dispara revisión/actualización relacional. La continuación usa el mensaje visible original del usuario y, al completar la misma burbuja, conserva el recibo idempotente por turno. El E2E real con reinicio y el gate M4 de objetivos durables siguen pendientes; consulta [STATUS.md](./STATUS.md).

### AC2 + Plugins P2 + Convivencia 14B (rev.do)

- AC2: plan breve de recovery + 2º paso seguro de solo-lectura
- Plugins P2: panel ▶ con source, catalog IPC, `panelRunnable` en schema
- 14B: presupuestos de contexto por tamaño de modelo + dedupe de primera frase entre turnos

### CV1 — Companion vivo (rev.dn)

- Iniciativa: menos idle tras harness/tools (`post-harness`), timer no se “congela” en burbujas host.
- Aperturas: dedupe `¡Ay, Nombre!` con historial reciente (2+); system prompt más estricto.
- Memoria en tono: saludos inyectan 1 favorito/like; chat default no deja la individualidad en cero; iniciativa usa favorites del asistente.


### Companion A1–A3 (rev.ds)

- Memoria asistente: inyección selectiva + favoritos; smoke en COMPANION-SMOKE.md.
- Host:  humanizado (sin JSON crudo).
- Documentos: .docx/.pdf vía plugin  + IPC .
- Web: intent ampliado (investiga, actualidad, estrenos).

### Qué falta (prioridad razonable)

1. **Cerrar el loop companion** — que la memoria del asistente se llene de verdad en uso diario y se note en el tono (sin lists robóticas).
2. **Iniciativa estable** — mensajes definidos por personalidad, silencio respetado, respuestas no descartadas por formato y scheduler sin loops; faltan persistencia B6 y autodiagnóstico UI.
3. **Autocorrección guiada** — de “Forge en error” a plan corto + tool, sin saturar el chat.
4. **Pruebas de convivencia** — conversaciones largas con 14B: sin repetición de burbuja, sin mezclar gustos, sin perder nombre/rol.
5. **Camino a 1.0** — instalador, E2E smoke del flujo principal, plugins de terceros documentados.

### Qué no es prioritario ahora

- Reabrir FaceID con más tags a ciegas  
- Paridad total con ChatGPT  
- Reentrenamiento del LLM local  

---

## Lectura rápida para contribuidores

- **Companion** = identidad + calidez + local-first.  
- **Relación** = personalidad como *meta* + `relationshipState` + memoria dual.  
- **Inteligencia operativa** = diagnosticar ya; autocorregir después, con tools.  
- **Código nuevo** = módulo o plugin; no crecer el hook del chat.

Última actualización orientativa: documentación alineada a la línea 0.10.10 (evolución companion + memoria).

## Prioridad de producto (ley)

1. **Parecer humana** — ver [HUMAN-PRIORITY.md](./HUMAN-PRIORITY.md). Inquebrantable.
2. Companion (iniciativa, vínculo, memoria dual).
3. Plugins modulares.
4. Identidad de imagen.
5. Agenda y harness como *infraestructura*, no como voz del personaje.

## Avance Companion (rev.cz)

- Iniciativa LLM con `HUMAN_PRIORITY` + `MODEL_AGENCY` y etapa de vínculo.
- `bumpTurns` en cada respuesta completada → stage stranger→…→intimate con uso real.
- Templates solo como respaldo si el modelo local no responde; preferencia modelo con timeout más amplio.


## Companion uso diario (rev.db)

- Límite diario de iniciativa según etapa de vínculo (intimate un poco más).
- Snooze expirado se limpia solo (no queda bloqueada).
- Stage pasa al gate de iniciativa; timeout LLM más generoso.
