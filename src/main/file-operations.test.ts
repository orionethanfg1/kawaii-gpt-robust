import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { copyFileWithoutOverwrite, moveFileWithoutOverwrite } from './file-operations'

describe('managed file operations', () => {
  let root = ''

  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true })
    root = ''
  })

  it('copies without replacing an existing destination', async () => {
    root = await mkdtemp(join(tmpdir(), 'kawaii-file-copy-'))
    const source = join(root, 'source.txt')
    const destination = join(root, 'destination.txt')
    await writeFile(source, 'source')
    await writeFile(destination, 'keep')

    await expect(copyFileWithoutOverwrite(source, destination)).rejects.toMatchObject({
      code: 'EEXIST'
    })
    expect(await readFile(destination, 'utf8')).toBe('keep')
  })

  it('moves a file without replacing an existing destination', async () => {
    root = await mkdtemp(join(tmpdir(), 'kawaii-file-move-'))
    const source = join(root, 'source.txt')
    const destination = join(root, 'destination.txt')
    const moved = join(root, 'moved.txt')
    await writeFile(source, 'source')
    await writeFile(destination, 'keep')

    await expect(moveFileWithoutOverwrite(source, destination)).rejects.toMatchObject({
      code: 'EEXIST'
    })
    expect(await readFile(source, 'utf8')).toBe('source')
    expect(await readFile(destination, 'utf8')).toBe('keep')

    await moveFileWithoutOverwrite(source, moved)
    expect(await readFile(moved, 'utf8')).toBe('source')
    await expect(readFile(source)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
