import { afterAll, describe, expect, test } from 'bun:test'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

// alerts-manager reads ALERTS_DIR at import time and keeps module state, so each scenario runs in its own process.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alerts-'))
const mod = path.join(import.meta.dir, 'alerts-manager.ts')
const file = path.join(dir, 'alerts.json')

function run(script: string): string {
  const r = Bun.spawnSync(['bun', '-e', `const m = await import(${JSON.stringify(mod)}); ${script}`], {
    env: { ...process.env, ALERTS_DIR: dir },
    stderr: 'pipe'
  })
  expect(r.exitCode).toBe(0)
  return r.stdout.toString().trim().split('\n').pop() ?? ''
}

describe('alerts-manager persistence', () => {
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  test('saves alerts atomically and leaves no temp file', () => {
    const id = run(`console.log(m.addAlert({ ticker: 'PETR4.SA', type: 'price', condition: 'above', value: 50 }).id)`)
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8'))
    expect(saved.map((x: { id: string }) => x.id)).toContain(id)
    expect(fs.readdirSync(dir).filter(f => f.endsWith('.tmp'))).toEqual([])
  })

  test('a corrupt alerts file is kept aside instead of being overwritten', () => {
    fs.writeFileSync(file, '{"truncated":')
    expect(run(`console.log(m.loadAlerts().length)`)).toBe('0')
    const kept = fs.readdirSync(dir).filter(f => f.startsWith('alerts.json.corrupt-'))
    expect(kept.length).toBe(1)
    expect(fs.readFileSync(path.join(dir, kept[0]!), 'utf-8')).toBe('{"truncated":')
  })

  test('a non-array JSON is rejected and quarantined', () => {
    fs.writeFileSync(file, '{"a":1}')
    expect(run(`console.log(m.loadAlerts().length)`)).toBe('0')
    expect(fs.existsSync(file)).toBe(false)
  })

  test('a failed check releases the lock so the next cycle still runs', () => {
    const out = run(`
      m.addAlert({ ticker: 'PETR4.SA', type: 'price', condition: 'above', value: 50 });
      let failed = false;
      try {
        await m.checkAlertsOnce(async () => ({ price: { valueOf() { throw new Error('boom') } }, rsi: null, action: 'hold' }));
      } catch { failed = true; }
      const second = await m.checkAlertsOnce(async () => ({ price: 60, rsi: null, action: 'hold' }));
      console.log(JSON.stringify({ failed, triggered: second.length }));
    `)
    expect(JSON.parse(out)).toEqual({ failed: true, triggered: 1 })
  })

  describe('com o bot do Telegram em outro processo', () => {
    const other = (code: string) =>
      `Bun.spawnSync(['bun', '-e', ${JSON.stringify(`const m = await import(${JSON.stringify(mod)}); ${code}`)}]);`
    const petr = `m.addAlert({ ticker: 'PETR4.SA', type: 'price', condition: 'above', value: 50 });`
    const vale = `m.addAlert({ ticker: 'VALE3.SA', type: 'price', condition: 'below', value: 60 });`
    const reset = () => fs.rmSync(file, { force: true })

    test('vê o alerta criado pelo outro processo e não o apaga ao gravar', () => {
      reset()
      const out = run(`
        ${petr}
        ${other(vale)}
        const seen = m.getAlerts().map(a => a.ticker);
        m.addAlert({ ticker: 'ITUB4.SA', type: 'price', condition: 'above', value: 30 });
        console.log(JSON.stringify(seen));
      `)
      expect(JSON.parse(out)).toEqual(['PETR4.SA', 'VALE3.SA'])
      expect(JSON.parse(fs.readFileSync(file, 'utf-8')).map((a: { ticker: string }) => a.ticker)).toEqual(['PETR4.SA', 'VALE3.SA', 'ITUB4.SA'])
    })

    test('alerta removido durante a busca de cotações não dispara nem ressuscita', () => {
      reset()
      const out = run(`
        ${petr}
        const fired = await m.checkAlertsOnce(async () => {
          ${other('m.deleteAlert(m.getAlerts()[0].id);')}
          return { price: 60, rsi: null, action: 'hold' };
        });
        console.log(JSON.stringify({ fired: fired.length, left: m.getAlerts().length }));
      `)
      expect(JSON.parse(out)).toEqual({ fired: 0, left: 0 })
    })

    test('só relê o disco quando o arquivo muda', () => {
      reset()
      expect(run(`${petr} const a = m.getAlerts(); console.log(a === m.getAlerts());`)).toBe('true')
    })

    test('arquivo sumido (volume fora do ar) não zera os alertas em memória', () => {
      reset()
      expect(run(`${petr} (await import('fs')).rmSync(${JSON.stringify(file)}); console.log(m.getAlerts().length);`)).toBe('1')
    })
  })
})
