# Estado del proyecto

| Campo | Valor |
|-------|--------|
| Versión | **0.12.0-beta** |
| Revisión | **rev.ka** |
| Fuente de verdad del objetivo persistente | `docs/PERSISTENT-JARVIS-ROADMAP.md` |
| Fecha de esta nota | 2026-12-21 |

## Gates memoria (M)

| Gate | Estado |
|------|--------|
| M0 snapshot export/import + confirm | **Cerrado** |
| M1 pure (write-gate, forgotten, harness reinicio) | **Cerrado** (E2E Electron real **abierto**) |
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
| D0–D3 documento/elenco | Cerrado |
| B1.1+ fakes/E2E regresión | Abierto (fallos baseline conversation conocidos) |
| T conciencia temporal/clima | **Cerrado parcial→T3 (rev.jv session durable)** |
| A actividades (ajedrez/aventura/resumen) | Planificado (no implementado) |

## Documentación canónica

- Objetivo Jarvis/companion: `docs/PERSISTENT-JARVIS-ROADMAP.md`
- Changelog de revisiones: `CHANGELOG.md`
- Misión producto: `docs/MISSION.md`

Planes históricos de memoria/estabilización anteriores a M0–M3 quedan **superseded** por el roadmap persistente.

La suite automatizada cubre ahora la elegibilidad de memoria para respuestas incompletas/completadas y la selección del mensaje visible original en una continuación. Sigue pendiente validar el recorrido real en Electron con límite de tokens bajo y revisión del estado de memoria tras reinicio.
