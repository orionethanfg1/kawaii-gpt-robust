export type LocalRuntimeDiagnosticEvent = {
  at: string
  source: 'initiative' | 'provider'
  event: string
  provider?: 'ollama' | 'lmstudio' | 'openai-compatible' | 'app'
  model?: string
  endpoint?: string
  status?: number
  durationMs?: number
  delayMs?: number
  reason?: string
  errorCode?: string
}

export type LocalRuntimeLogReadResult =
  | {
      ok: true
      entries: LocalRuntimeDiagnosticEvent[]
      truncated: boolean
      invalidLines: number
    }
  | { ok: false; errorCode: 'read-failed' }

export type InitiativeDiagnosticSeverity = 'ok' | 'info' | 'warning' | 'error' | 'unknown'

export type InitiativeDiagnosticEvidence = Pick<
  LocalRuntimeDiagnosticEvent,
  'at' | 'source' | 'event' | 'provider' | 'model' | 'endpoint' | 'status' | 'delayMs' | 'reason' | 'errorCode'
>

export type InitiativeDiagnosticReport = {
  generatedAt: string
  latestEventAt?: string
  eventCount: number
  truncated: boolean
  invalidLines: number
  severity: InitiativeDiagnosticSeverity
  title: string
  summary: string
  nextStep: string
  evidence: InitiativeDiagnosticEvidence[]
}

const REASON_TEXT: Record<string, string> = {
  'activity-mode': 'Hay otra actividad de la app en primer plano.',
  'chat-busy': 'El chat está ocupado; la iniciativa se pospone.',
  disabled: 'La iniciativa está desactivada en los ajustes.',
  'empty-conversation': 'La conversación activa todavía no tiene mensajes.',
  'no-active-conversation': 'No hay una conversación activa.',
  'no-local-model': 'No se encontró un modelo local elegible.',
  'quiet-hours': 'La hora actual está dentro del horario silencioso.',
  snooze: 'La iniciativa está pospuesta por snooze.',
  streaming: 'Hay una respuesta del chat todavía en streaming.',
  'expired-attempt-lease': 'Un intento anterior expiró sin mensaje recuperable.',
  'revision-conflict': 'Otra instancia escribió el estado del scheduler primero.',
  'message-found': 'Se recuperó el mensaje asociado al intento pendiente.',
  'lease-active': 'Un intento anterior sigue protegido por su lease.',
  'lease-expired': 'El lease venció; el reintento queda sujeto a backoff.',
  'chat-store-write-failed': 'No se confirmó la persistencia del mensaje.'
}

function evidenceFor(
  event: LocalRuntimeDiagnosticEvent
): InitiativeDiagnosticEvidence {
  return {
    at: event.at,
    source: event.source,
    event: event.event,
    ...(event.provider ? { provider: event.provider } : {}),
    ...(event.model ? { model: event.model } : {}),
    ...(event.endpoint ? { endpoint: event.endpoint } : {}),
    ...(event.status !== undefined ? { status: event.status } : {}),
    ...(event.delayMs !== undefined ? { delayMs: event.delayMs } : {}),
    ...(event.reason ? { reason: event.reason } : {}),
    ...(event.errorCode ? { errorCode: event.errorCode } : {})
  }
}

function findingFor(
  event: LocalRuntimeDiagnosticEvent,
  now: number,
  allEvents: LocalRuntimeDiagnosticEvent[]
): Omit<InitiativeDiagnosticReport, 'generatedAt' | 'latestEventAt' | 'eventCount' | 'truncated' | 'invalidLines'> {
  const reason = event.reason ? REASON_TEXT[event.reason] || `Motivo registrado: ${event.reason}.` : ''
  const evidence: InitiativeDiagnosticEvidence[] = [evidenceFor(event)]
  const withEvidence = (
    severity: InitiativeDiagnosticSeverity,
    title: string,
    summary: string,
    nextStep: string
  ) => ({ severity, title, summary, nextStep, evidence })

  if (
    event.event === 'scheduler-state-load-failed' ||
    event.event === 'scheduler-state-persist-failed' ||
    event.event === 'initiative-message-persist-failed'
  ) {
    return withEvidence(
      'error',
      'Falló la persistencia del scheduler',
      'El scheduler se detuvo de forma segura porque no pudo confirmar el estado o el mensaje.',
      'Revisa el log local y el acceso de escritura a userData. No borres el archivo de estado sin guardar una copia para diagnóstico.'
    )
  }

  if (event.event === 'initiative-sent') {
    return withEvidence(
      'ok',
      'La iniciativa se entregó',
      'El registro confirma que se guardó una iniciativa.',
      'No hace falta reparar nada. Si el mensaje no aparece, revisa el historial de la conversación activa.'
    )
  }

  if (event.event === 'llm-chose-silence') {
    return withEvidence(
      'ok',
      'El modelo eligió guardar silencio',
      'SILENCIO es una decisión válida de personalidad, no un fallo del proveedor.',
      'Espera el intervalo configurado; no se fuerza una segunda respuesta.'
    )
  }

  if (event.event === 'initiative-retry-backoff') {
    const relatedFailure = [...allEvents]
      .reverse()
      .find(
        (candidate) =>
          candidate.source === 'provider' &&
          candidate.event === 'request-failed' &&
          Date.parse(candidate.at) <= Date.parse(event.at) &&
          Date.parse(candidate.at) >= Date.parse(event.at) - 120_000
      )
    if (relatedFailure) evidence.push(evidenceFor(relatedFailure))
    return withEvidence(
      'warning',
      'Hay un reintento en backoff',
      `${reason || 'El scheduler registró un fallo recuperable.'}${relatedFailure ? ' Se encontró un fallo cercano del runtime local, pero no hay ID de correlación para asegurar que corresponda a esta iniciativa.' : ''}${event.delayMs !== undefined ? ` Próximo intento no antes de ${Math.ceil(event.delayMs / 1000)} s.` : ''}`,
      relatedFailure
        ? 'Comprueba el estado del runtime y el endpoint mostrado; vuelve a analizar tras el siguiente intento.'
        : 'Revisa si el modelo local y su runtime están disponibles; evita reiniciar repetidamente la iniciativa.'
    )
  }

  if (event.event === 'pending-attempt-reconciled') {
    if (event.reason === 'message-found') {
      return withEvidence(
        'ok',
        'Se reconcilió un envío tras el reinicio',
        'El ID del intento coincide con un mensaje persistido; no se debe generar otro.',
        'No requiere acción.'
      )
    }
    return withEvidence(
      event.reason === 'lease-expired' ? 'warning' : 'info',
      event.reason === 'lease-expired' ? 'Expiró un intento interrumpido' : 'Hay un intento protegido por lease',
      `${reason || 'El resultado del intento todavía no se puede confirmar.'}${event.delayMs !== undefined ? ` Espera aproximada: ${Math.ceil(event.delayMs / 1000)} s.` : ''}`,
      'No cierres la app durante el periodo indicado. Tras expirar, el scheduler puede reintentar si no encuentra el mensaje.'
    )
  }

  if (event.event === 'blocked' || event.event === 'gate-blocked') {
    const isInformational = [
      'disabled',
      'no-active-conversation',
      'empty-conversation',
      'activity-mode',
      'chat-busy',
      'streaming',
      'quiet-hours',
      'snooze'
    ].includes(event.reason || '')
    const nextStep =
      event.reason === 'no-local-model'
        ? 'Selecciona un modelo local disponible en Ajustes → Modelos.'
        : event.reason === 'no-active-conversation' || event.reason === 'empty-conversation'
          ? 'Abre una conversación con mensajes para reactivar el scheduler.'
          : event.reason === 'disabled'
            ? 'Activa la iniciativa en la configuración de personalidad si deseas usarla.'
            : 'Espera a que termine el bloqueo y observa el siguiente evento del scheduler.'
    return withEvidence(
      isInformational ? 'info' : 'warning',
      'La iniciativa está bloqueada por una condición',
      reason || 'El scheduler no consideró elegible el contexto actual.',
      nextStep
    )
  }

  if (event.event === 'llm-decision-empty' || event.event === 'llm-returned-no-message' || event.event === 'initiative-not-sent') {
    return withEvidence(
      'warning',
      'No se produjo un mensaje visible',
      reason || 'La salida estaba vacía o no cumplía el contrato visible; se aplicó una espera.',
      'Comprueba que el runtime responde y que el modelo devuelve texto dirigido al usuario o SILENCIO.'
    )
  }

  if (event.event === 'timer-scheduled') {
    const dueAt = Date.parse(event.at) + (event.delayMs || 0)
    if (dueAt > now) {
      return withEvidence(
        'info',
        'La iniciativa está programada',
        `El siguiente chequeo está previsto en aproximadamente ${Math.ceil((dueAt - now) / 1000)} s.`,
        'Mantén la app abierta y espera el siguiente chequeo.'
      )
    }
    return withEvidence(
      'warning',
      'El timer venció sin registrar su ejecución',
      'El historial no contiene un timer-fired posterior al último timer-scheduled vencido. Esto puede ocurrir si la ventana/renderer se cerró o el log quedó incompleto.',
      'Confirma que la app sigue abierta (también puede estar oculta en la bandeja) y vuelve a analizar después de unos segundos.'
    )
  }

  if (event.event === 'timer-fired') {
    const relatedFailure = [...allEvents]
      .reverse()
      .find(
        (candidate) =>
          candidate.source === 'provider' &&
          candidate.event === 'request-failed' &&
          Date.parse(candidate.at) >= Date.parse(event.at) &&
          Date.parse(candidate.at) <= now
      )
    if (relatedFailure && now - Date.parse(relatedFailure.at) <= 120_000) {
      evidence.push(evidenceFor(relatedFailure))
      return withEvidence(
        'warning',
        'Coincide un fallo reciente del runtime local',
        'Hay una petición local fallida después del timer; el log no incluye un ID de correlación y no demuestra por sí solo que esa petición perteneciera a la iniciativa.',
        'Comprueba Ollama/LM Studio y vuelve a ejecutar el análisis tras el siguiente intento.'
      )
    }
    if (now - Date.parse(event.at) > 180_000) {
      return withEvidence(
        'warning',
        'El timer se ejecutó, pero falta un resultado final',
        'No aparece un evento posterior de envío, silencio o backoff. El ciclo pudo interrumpirse o el registro puede estar incompleto.',
        'Revisa que la app y el runtime local sigan activos; después consulta el nuevo evento.'
      )
    }
    return withEvidence(
      'info',
      'La evaluación acaba de comenzar',
      'Todavía no hay un evento final de envío, silencio o backoff.',
      'Espera a que termine la evaluación local y vuelve a analizar.'
    )
  }

  return withEvidence(
    'unknown',
    'No hay un diagnóstico concluyente',
    `El último evento registrado fue ${event.event}.`,
    'Vuelve a analizar después del siguiente ciclo; si persiste, comparte solo el código del evento y la hora.'
  )
}

const SEVERITY_RANK: Record<InitiativeDiagnosticSeverity, number> = {
  error: 4,
  warning: 3,
  info: 2,
  ok: 1,
  unknown: 0
}

export function analyzeInitiativeLog(
  input: LocalRuntimeDiagnosticEvent[],
  options: { now?: number; truncated?: boolean; invalidLines?: number } = {}
): InitiativeDiagnosticReport {
  const now = options.now ?? Date.now()
  const events = input
    .filter((entry) => Number.isFinite(Date.parse(entry.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(-250)
  const initiativeEvents = events.filter((entry) => entry.source === 'initiative')
  const latest = initiativeEvents[initiativeEvents.length - 1]
  if (!latest) {
    const providerEvent = events[events.length - 1]
    return {
      generatedAt: new Date(now).toISOString(),
      latestEventAt: providerEvent?.at,
      eventCount: events.length,
      truncated: Boolean(options.truncated),
      invalidLines: options.invalidLines || 0,
      severity: 'unknown',
      title: 'Aún no hay eventos de iniciativa',
      summary: providerEvent
        ? 'El log contiene eventos del runtime local, pero no eventos del scheduler; no se puede atribuir su actividad a una iniciativa.'
        : 'El log no contiene ciclos del scheduler para analizar.',
      nextStep: 'Activa la iniciativa y espera a que se programe el primer chequeo.',
      evidence: providerEvent ? [evidenceFor(providerEvent)] : []
    }
  }

  const finding = findingFor(latest, now, events)
  const stale = now - Date.parse(latest.at) > 24 * 60 * 60_000
  const summary = stale
    ? `${finding.summary} El evento más reciente tiene más de 24 horas; el estado actual puede haber cambiado.`
    : finding.summary
  return {
    generatedAt: new Date(now).toISOString(),
    latestEventAt: latest.at,
    eventCount: events.length,
    truncated: Boolean(options.truncated),
    invalidLines: options.invalidLines || 0,
    ...finding,
    severity: stale && SEVERITY_RANK[finding.severity] < SEVERITY_RANK.warning
      ? 'warning'
      : finding.severity,
    summary,
    evidence: finding.evidence.slice(0, 3)
  }
}
