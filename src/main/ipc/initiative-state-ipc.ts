import { app, ipcMain } from 'electron'
import { readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  createDefaultInitiativeSchedulerState,
  parseInitiativeSchedulerState,
  type InitiativeSchedulerState,
  type InitiativeSchedulerStateResult
} from '../../core/conversation/initiative-scheduler-state'

let writeQueue: Promise<void> = Promise.resolve()

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation)
  writeQueue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}

function statePath(): string {
  return join(app.getPath('userData'), 'initiative-scheduler-v1.json')
}

async function readState(): Promise<InitiativeSchedulerStateResult> {
  let contents: string
  try {
    contents = await readFile(statePath(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { ok: true, state: createDefaultInitiativeSchedulerState() }
    }
    console.error('[initiative-state] read failed', error)
    return { ok: false, errorCode: 'read-failed' }
  }

  try {
    const parsed: unknown = JSON.parse(contents)
    const result = parseInitiativeSchedulerState(parsed)
    if (!result.ok) console.error('[initiative-state] stored state is invalid')
    return result
  } catch (error) {
    console.error('[initiative-state] stored state could not be parsed', error)
    return { ok: false, errorCode: 'invalid-state' }
  }
}

async function writeState(state: InitiativeSchedulerState): Promise<boolean> {
  const target = statePath()
  const temporary = `${target}.${process.pid}.tmp`
  try {
    await writeFile(temporary, JSON.stringify(state), 'utf8')
    await rename(temporary, target)
    return true
  } catch (error) {
    console.error('[initiative-state] write failed', error)
    try {
      await unlink(temporary)
    } catch (cleanupError) {
      if ((cleanupError as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error('[initiative-state] temporary file cleanup failed', cleanupError)
      }
    }
    return false
  }
}

export function registerInitiativeStateIpc(): void {
  ipcMain.handle('initiative-state:load', () => readState())
  ipcMain.handle('initiative-state:save', (_event, input: unknown) =>
    serialized(async () => {
      const parsedInput = parseInitiativeSchedulerState(input)
      if (!parsedInput.ok) return parsedInput

      const currentResult = await readState()
      if (!currentResult.ok) return currentResult
      if (parsedInput.state.revision !== currentResult.state.revision) {
        return {
          ok: false,
          errorCode: 'revision-conflict',
          current: currentResult.state
        } satisfies InitiativeSchedulerStateResult
      }

      const nextState = {
        ...parsedInput.state,
        revision: currentResult.state.revision + 1
      }
      if (!(await writeState(nextState))) {
        return { ok: false, errorCode: 'write-failed' } satisfies InitiativeSchedulerStateResult
      }
      return { ok: true, state: nextState } satisfies InitiativeSchedulerStateResult
    })
  )
}
