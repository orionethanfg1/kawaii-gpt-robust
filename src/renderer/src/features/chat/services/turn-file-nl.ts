/**
 * File NL path (X6) — system guidance when the user talks about files/folders.
 * Tools still run via post-reply harness with approval; this only shapes the prompt.
 */
import type { DecisionPacket } from '@core/agent/decision-packet'

export const FILE_NL_TOOL_NAMES = [
  'list_library',
  'describe_file',
  'classify_file',
  'read_text_file',
  'show_in_folder',
  'copy_file',
  'move_file',
  'rename_file',
  'delete_file',
  'propose_file_edit',
  'apply_file_edit'
] as const

export function packetWantsFileNl(packet: DecisionPacket | null | undefined): boolean {
  if (!packet) return false
  return (
    packet.task === 'files' ||
    packet.task === 'mixed' ||
    packet.inject.library ||
    (packet.needsTools && /files|lib/i.test(packet.reason))
  )
}

export function buildFileNlSystemBlock(opts?: { characterName?: string }): string {
  const who = opts?.characterName?.trim() || 'el asistente'
  return (
    '[ARCHIVOS — NL → tools]\n' +
    `${who} puede ayudar con archivos **solo dentro de las carpetas administradas por Kawaii**.\n` +
    'Si el usuario pide listar, clasificar, mover, copiar, renombrar o borrar:\n' +
    '1) Responde breve en lenguaje natural.\n' +
    '2) Emite un bloque <<<APP_ACTION>>> con tools permitidas: ' +
    FILE_NL_TOOL_NAMES.join(', ') +
    '.\n' +
    '3) list_library sin path muestra las carpetas administradas; para navegar, pasa el path exacto de una carpeta devuelto anteriormente y usa offset/limit para paginar.\n' +
    '4) list_library solo enumera elementos del nivel pedido: no lee contenido ni recorre subcarpetas automáticamente.\n' +
    '5) No inventes rutas absolutas ni uses rutas fuera de las carpetas administradas por Kawaii.\n' +
    '6) Las mutaciones y apply_file_edit siempre requieren aprobación explícita en la UI; no aceptes confirm:true del modelo como consentimiento ni declares éxito antes del resultado ok.\n' +
    '7) Para cambiar texto, usa propose_file_edit para mostrar primero el diff; no uses apply_file_edit hasta que el usuario pida aplicarlo. La app volverá a mostrar el diff completo para aprobación.\n' +
    '8) read_text_file solo cuando el usuario pide leer o resumir un archivo; usa el límite mínimo necesario y no solicites el documento completo por defecto.\n' +
    '9) Si solo pregunta qué hay en la biblioteca, usa list_library.\n' +
    '10) Si pide abrir carpeta en el explorador, usa show_in_folder.'
  )
}
