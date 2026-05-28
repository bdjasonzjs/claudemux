import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { claudeHistory } from '../../../src/engines/claude/history'
import { encodeProjectDir } from '../../../src/persistence/paths'
import type { ClaudeVerbEnv } from '../../../src/engines/claude/env'

let root: string | undefined

function line(entry: unknown): string {
  return JSON.stringify(entry)
}

function user(text: string, timestamp: string): string {
  return line({ type: 'user', message: { role: 'user', content: text }, timestamp })
}

function assistant(text: string, timestamp: string): string {
  return line({
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text }] },
    timestamp,
  })
}

function env(dispatcherDir: string, projectsDir: string): ClaudeVerbEnv {
  return {
    dispatcherDir,
    projectsDir,
    runColumn: async () => ({ code: 1, stdout: '', stderr: 'runColumn should not be called\n' }),
    runTmux: async () => ({ code: 1, stdout: '', stderr: 'runTmux should not be called\n' }),
  }
}

describe('claude history detail turns', () => {
  afterEach(() => {
    if (root !== undefined) rmSync(root, { recursive: true, force: true })
    root = undefined
  })

  test('detail mode renders recent user/assistant turns newest-first with --turns', async () => {
    root = mkdtempSync('/tmp/cmxh-turns-')
    const dispatcherDir = join(root, 'dispatcher')
    const repo = join(dispatcherDir, 'repo')
    const projectsDir = join(root, 'projects')
    const projectDir = join(projectsDir, encodeProjectDir(repo))
    mkdirSync(projectDir, { recursive: true })
    mkdirSync(repo, { recursive: true })

    const sid = '52778285-eab4-4b56-8a66-e3cfcff5d84c'
    writeFileSync(join(projectDir, `${sid}.jsonl`), [
      user('first user', '2026-05-12T09:00:00.000Z'),
      assistant('first assistant', '2026-05-12T09:00:01.000Z'),
      user('second user', '2026-05-12T09:00:02.000Z'),
      assistant('second assistant', '2026-05-12T09:00:03.000Z'),
      user('third user', '2026-05-12T09:00:04.000Z'),
      assistant('third assistant', '2026-05-12T09:00:05.000Z'),
    ].join('\n') + '\n')

    const result = await claudeHistory(['repo', sid.slice(0, 8), repo, '2'], env(dispatcherDir, projectsDir))

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('recent turns (newest first):\n')
    expect(result.stdout).toContain(
      'turn 1:\n' +
      '  user:\n' +
      '    third user\n' +
      '  assistant:\n' +
      '    third assistant\n' +
      'turn 2:\n' +
      '  user:\n' +
      '    second user\n' +
      '  assistant:\n' +
      '    second assistant',
    )
    expect(result.stdout).not.toContain('first assistant')
  })
})
