import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { codexHistory } from '../../../src/engines/codex/history'
import type { EngineContext } from '../../../src/engines/types'

let root: string | undefined

function ctx(now = 1_800_000_000_000): EngineContext {
  return {
    now: () => now,
    env: { ...process.env, CLAUDEMUX_CODEX_SESSIONS_ROOT: root ?? '' },
  }
}

function writeRollout(threadId: string, lines: readonly unknown[]): string {
  const dir = join(root ?? '', '2026', '05', '24')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `rollout-2026-05-24T00-00-00-${threadId}.jsonl`)
  writeFileSync(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
  return file
}

function sessionMeta(threadId: string, cwd: string): unknown {
  return {
    timestamp: '2026-05-24T00:00:00.000Z',
    type: 'session_meta',
    payload: { id: threadId, cwd },
  }
}

function user(message: string, second: string): unknown {
  return {
    timestamp: `2026-05-24T00:00:${second}.000Z`,
    type: 'event_msg',
    payload: { type: 'user_message', message },
  }
}

function assistant(message: string, second: string): unknown {
  return {
    timestamp: `2026-05-24T00:00:${second}.000Z`,
    type: 'event_msg',
    payload: { type: 'agent_message', phase: 'final_answer', message },
  }
}

describe('codex history detail turns', () => {
  afterEach(() => {
    if (root !== undefined) rmSync(root, { recursive: true, force: true })
    root = undefined
  })

  test('detail mode renders recent user/assistant turns newest-first', () => {
    root = mkdtempSync('/tmp/cmxc-turns-')
    const cwd = mkdtempSync('/tmp/cmxc-cwd-')
    const threadId = '019e5f5f-2e57-7abc-8def-123456789abf'
    writeRollout(threadId, [
      sessionMeta(threadId, cwd),
      user('first user', '01'),
      assistant('first assistant', '02'),
      user('second user', '03'),
      assistant('second assistant', '04'),
      user('third user', '05'),
      assistant('third assistant', '06'),
    ])

    const result = codexHistory({ name: 'codex-reviewer', cwd, index: threadId.slice(0, 8), turns: 2 }, ctx())

    expect(result.kind).toBe('detail')
    expect(result.tmResult?.stdout).toContain(
      'recent turns (newest first):\n' +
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
    expect(result.tmResult?.stdout).not.toContain('first assistant')
    rmSync(cwd, { recursive: true, force: true })
  })

  test('detail mode does not synthesize a turn from unrelated first prompt and last reply', () => {
    root = mkdtempSync('/tmp/cmxc-turns-')
    const cwd = mkdtempSync('/tmp/cmxc-cwd-')
    const threadId = '019e5f5f-2e57-7abc-8def-123456789ac0'
    writeRollout(threadId, [
      sessionMeta(threadId, cwd),
      user('first user only', '01'),
    ])

    const result = codexHistory({ name: 'codex-reviewer', cwd, index: threadId.slice(0, 8), turns: 2 }, ctx())

    expect(result.kind).toBe('detail')
    expect(result.tmResult?.stdout).toContain('first prompt:\n  first user only')
    expect(result.tmResult?.stdout).toContain(
      'recent turns (newest first):\n' +
      '  (turn detail unavailable)',
    )
    rmSync(cwd, { recursive: true, force: true })
  })
})
