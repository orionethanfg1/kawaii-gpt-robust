import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  analyzeInitiativeLog,
  type InitiativeDiagnosticReport,
  type InitiativeDiagnosticSeverity
} from '@core/diagnostics/initiative-log-analysis'

const SEVERITY_STYLE: Record<InitiativeDiagnosticSeverity, string> = {
  ok: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
  info: 'border-sky-200 bg-sky-50/70 text-sky-950',
  warning: 'border-amber-200 bg-amber-50/70 text-amber-950',
  error: 'border-rose-200 bg-rose-50/70 text-rose-950',
  unknown: 'border-kawaii-border bg-white/70 text-kawaii-text'
}

export function InitiativeDiagnosticsPanel() {
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<InitiativeDiagnosticReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  const analyze = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await window.kawaii.localRuntimeLogRead()
      if (!result.ok) {
        throw new Error('No se pudo leer el registro local de runtime.')
      }
      setReport(
        analyzeInitiativeLog(result.entries, {
          truncated: result.truncated,
          invalidLines: result.invalidLines
        })
      )
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason)
      setError(message)
      console.error('[initiative-diagnostics] analysis failed', reason)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-kawaii-border bg-white/90 p-4 space-y-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-kawaii-text">Autodiagnóstico de iniciativas</h3>
          <p className="mt-1 text-[11px] leading-relaxed text-kawaii-text-muted">
            Correlaciona localmente los últimos eventos del scheduler y del runtime. No envía
            conversaciones, prompts ni logs a un modelo y no aplica reparaciones.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void analyze()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-kawaii-border bg-white px-3 py-1.5 text-[11px] hover:bg-kawaii-pink-soft/40 disabled:opacity-50"
        >
          <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
          {busy ? 'Analizando…' : report ? 'Actualizar' : 'Analizar'}
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
          {error}
        </p>
      ) : null}

      {report ? (
        <div className={`rounded-xl border p-3 space-y-2 ${SEVERITY_STYLE[report.severity]}`} aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold">{report.title}</h4>
            <span className="text-[10px] opacity-75">
              {report.eventCount} eventos ·{' '}
              {report.latestEventAt
                ? new Date(report.latestEventAt).toLocaleString()
                : 'sin actividad'}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">{report.summary}</p>
          <p className="text-[11px] leading-relaxed">
            <strong>Siguiente paso:</strong> {report.nextStep}
          </p>
          {report.truncated || report.invalidLines > 0 ? (
            <p className="text-[10px] opacity-80">
              {report.truncated ? 'Se analizó una ventana truncada del log. ' : ''}
              {report.invalidLines > 0
                ? `${report.invalidLines} líneas inválidas se omitieron.`
                : ''}
            </p>
          ) : null}
          {report.evidence.length ? (
            <ul className="space-y-1 border-t border-current/10 pt-2">
              {report.evidence.map((entry, index) => (
                <li key={`${entry.at}-${entry.event}-${index}`} className="text-[10px] leading-relaxed">
                  <time dateTime={entry.at} className="opacity-70">
                    {new Date(entry.at).toLocaleTimeString()}
                  </time>{' '}
                  · {entry.source}/{entry.event}
                  {entry.reason ? ` · motivo: ${entry.reason}` : ''}
                  {entry.provider ? ` · ${entry.provider}` : ''}
                  {entry.model ? ` · ${entry.model}` : ''}
                  {entry.endpoint ? ` · ${entry.endpoint}` : ''}
                  {entry.status !== undefined ? ` · HTTP ${entry.status}` : ''}
                  {entry.delayMs !== undefined ? ` · ${Math.ceil(entry.delayMs / 1000)} s` : ''}
                  {entry.errorCode ? ` · ${entry.errorCode}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-kawaii-border px-3 py-2 text-[11px] text-kawaii-text-muted">
          Ejecuta el análisis para ver la última causa registrada y la evidencia técnica asociada.
        </p>
      )}
    </section>
  )
}
