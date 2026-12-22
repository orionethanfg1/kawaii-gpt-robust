# Capa agente (Jarvis) — diseño

Complementa `MISSION.md` y `ROADMAP.md` fase Agente.

## Principio

```
Usuario → Chat (persona) → Harness (tools + límites) → Host (archivos / SO)
                ↑
         Un solo LLM residente (tools + vision + reasoning cuando exista)
```

El modelo **elige** dentro de un marco; la app **decide señales baratas**, **valida y ejecuta**.

El diseño objetivo usa un **DecisionPacket** (`docs/DECISION-LAYER-AND-JARVIS-COMPANION.md`): task, risk, scene, inject, modelHint, reason. Su existencia en la documentación no certifica que cada ruta de chat/tool lo construya y consuma de forma integrada; verificar el cableado por flujo y pruebas antes de declararlo cerrado. Python (plugins, embeddings opcionales) refuerza **idle / low-confidence**, no el path caliente por defecto.

Convive con companion: mismo residente, distinto *modo* de prompt (utilidad vs vínculo), nunca dos personalidades en dos modelos a la vez.

El modelo **elige** tools y redacción; la app **valida y ejecuta**.

## Archivos — capacidades y límites verificados (rev.kd; smoke Electron pendiente)

1. **Inventario**: `list_library` enumera las carpetas administradas bajo `userData` (`user-uploads`, `chat-attachments`, `app-context`, `images`, `generated-images`, `wardrobe`, `backups`). Acepta `path`, `offset` y `limit` para explorar y paginar un nivel por solicitud; no recorre carpetas automáticamente.
2. **Descripción / clasificación**: `describe_file` y `classify_file` aportan preview o clasificación heurística; no implican permiso para leer todo el contenido.
3. **Mutación**: `copy_file` / `move_file` / `rename_file` / `delete_file` muestran preview y requieren aprobación UI. El main valida archivos regulares bajo las raíces administradas, no sobrescribe destinos existentes y consume un ticket de un uso ligado a operación, origen y destino exactos.
4. **Edición de texto**: `propose_file_edit` muestra un diff acotado en chat; antes de `apply_file_edit`, la UI muestra el diff completo y la ruta. El main verifica un ticket de un uso vinculado al hash del contenido nuevo y al hash del original revisado; cambios concurrentes invalidan la aprobación. `confirm:true` no autoriza escritura.
5. **Rutas confiables**: `trustedFileRoots` no forma parte de estas herramientas. No habilitar carpetas externas hasta definir selector, consentimiento revocable y validación autoritativa en main.
6. **Lectura documental**: listar no provoca lecturas. `read_text_file` se usa bajo petición explícita y respeta límites; el texto enviado al modelo se recorta. La app no inyecta el documento completo automáticamente.
7. **Borrado**: preferir papelera del SO; nunca `rm -rf` de raíces del sistema. El flujo requiere aprobación UI.

### Estado B1-F — herramientas de archivo en carpetas administradas

Implementados la navegación acotada/paginable, los límites de ruta y los tickets exactos para mutación/edición, con pruebas unitarias e IPC focalizadas. Restan errores de disco y demostrar aprobación, rechazo, lectura limitada y auditoría en Electron siguiendo [SMOKE-0.12.md](./SMOKE-0.12.md). No sumar raíces externas, escritura recursiva ni ejecución de shell antes de cerrar ese gate.

## Bandeja y agenda

- Ventana cerrable a tray; proceso mínimo despierto para timers de agenda.
- Notificación: payload `{ convId, messageId? }` → `show()` + `setActive(convId)`.

## Comandos de host

| Permitido (v1) | No permitido (v1) |
|----------------|-------------------|
| `showItemInFolder` | Shell arbitrario |
| Abrir URL http(s) | Escritura fuera de allowlist |
| Abrir path de biblioteca | Instalar software silencioso |
| Preview de diff; aplicación solo tras gate UI exacto (smoke Electron pendiente) | Keylogging / captura global |

## Relación con Gemma 4 / similares

Apto como orquestador si expone tool_use + (ideal) vision. La app debe:

- Pasar schemas de tools claros
- Devolver observaciones **reales** (anti-alucinación ya en harness)
- No cargar un segundo modelo solo para “agente”
