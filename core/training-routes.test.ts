import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import app, { msUntilNextRun } from './index.ts'

const TOKEN = 'test-admin-token'
const saved = {
  ADMIN_TOKEN: process.env.ADMIN_TOKEN,
  TRAINING_COLLECT_CMD: process.env.TRAINING_COLLECT_CMD,
  TRAINING_RETRAIN_CMD: process.env.TRAINING_RETRAIN_CMD,
}

async function post(path: string): Promise<{ status: number; body: any }> {
  const res = await app.fetch(new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}` },
  }))
  return { status: res.status, body: await res.json() }
}

describe('training routes', () => {
  beforeAll(() => { process.env.ADMIN_TOKEN = TOKEN })
  afterAll(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  test('failed collect and retrain return 502 instead of claiming success', async () => {
    process.env.TRAINING_COLLECT_CMD = 'false'
    process.env.TRAINING_RETRAIN_CMD = 'false'
    const collect = await post('/api/training/collect')
    expect(collect.status).toBe(502)
    expect(collect.body).toMatchObject({ collected: false, exitCode: 1, code: 'COLLECT_FAILED' })

    const retrain = await post('/api/training/retrain')
    expect(retrain.status).toBe(502)
    expect(retrain.body).toMatchObject({ retrained: false, exitCode: 1, code: 'RETRAIN_FAILED' })
  })

  test('successful retrain reports the exit code and parsed F1', async () => {
    process.env.TRAINING_RETRAIN_CMD = 'echo F1: 0.42'
    const retrain = await post('/api/training/retrain')
    expect(retrain.status).toBe(200)
    expect(retrain.body).toMatchObject({ retrained: true, exitCode: 0, f1: '0.42' })
  })

  test('invalid NOTIFY_UTC_HOUR never yields a zero-delay loop', () => {
    expect(msUntilNextRun(Number.NaN)).toBeGreaterThan(0)
    expect(msUntilNextRun(Number.POSITIVE_INFINITY)).toBeGreaterThan(0)
    expect(msUntilNextRun(-1)).toBeGreaterThan(0)
    expect(msUntilNextRun(25)).toBeGreaterThan(0)
  })
})
