/**
 * M3 — TesterPanel
 */
import { SystemTesterPanel } from '../SystemTesterPanel'
import { InitiativeDiagnosticsPanel } from '../InitiativeDiagnosticsPanel'

export function TesterPanel() {
  return (
    <div id="settings-tester" className="scroll-mt-4 space-y-3">
      <InitiativeDiagnosticsPanel />
      <SystemTesterPanel />
    </div>
  )
}
