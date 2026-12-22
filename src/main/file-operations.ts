import { constants } from 'node:fs'
import { copyFile, link, unlink } from 'node:fs/promises'

export async function copyFileWithoutOverwrite(source: string, destination: string): Promise<void> {
  await copyFile(source, destination, constants.COPYFILE_EXCL)
}

export async function moveFileWithoutOverwrite(source: string, destination: string): Promise<void> {
  try {
    await link(source, destination)
    try {
      await unlink(source)
    } catch (error) {
      try {
        await unlink(destination)
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          'No se pudo completar el movimiento ni revertir el destino'
        )
      }
      throw error
    }
  } catch (error) {
    if (!isCrossDeviceError(error)) throw error
    await copyFileWithoutOverwrite(source, destination)
    try {
      await unlink(source)
    } catch (unlinkError) {
      try {
        await unlink(destination)
      } catch (cleanupError) {
        throw new AggregateError(
          [unlinkError, cleanupError],
          'No se pudo completar el movimiento ni revertir el destino copiado'
        )
      }
      throw unlinkError
    }
  }
}

function isCrossDeviceError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'EXDEV'
  )
}
