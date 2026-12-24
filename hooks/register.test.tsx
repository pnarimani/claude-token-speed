import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const wait = (ms: number) => {
  const until = Date.now() + ms
  while (Date.now() < until);
}

const STEP = { turnId: 't', index: 0, model: 'm', messageCount: 1 }

// Stands for the engine: one response of `ms`, with `cached` of 1000 input tokens from cache.
const setup = (on: On, ms: number) => {
  const engine = { cached: 900, modes: [] as readonly string[] }
  on('ui.render', { component: 'SessionMode' }, ($, e) => {
    engine.modes = e.props.modes
    const { Text } = $.ui.resolve(e)
    return <Text>{e.props.modes.join(' & ')}</Text>
  })
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'x'.repeat(350) } as const
    wait(ms)
    yield { kind: 'text', index: 0, text: 'x'.repeat(350) } as const
    return {
      turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' as const,
      usage: {
        input_tokens: 50, output_tokens: 1240, cache_read_input_tokens: engine.cached,
        cache_creation_input_tokens: 950 - engine.cached, model: 'm',
      },
    }
  })
  return engine
}

const PROPS = {
  plugin: 'token-speed', component: 'SessionMode', requestId: 'mode',
  surface: 'terminal', props: { modes: ['focus'] },
} as const

test('leaves the footer alone before the first response', async ($, on) => {
  const engine = setup(on, 0)
  await $.ui.mount(PROPS)
  expect(engine.modes).toEqual(['focus'])
})

test('shows a live speed while the response streams', async ($, on) => {
  const engine = setup(on, 600)
  let pieces = 0
  for await (const _ of $.turn.step(STEP)) if (++pieces === 2) await $.ui.mount(PROPS)
  expect(pieces).toBe(2)
  // 700 characters in 600 ms or a little more, at 3 characters a token.
  expect(engine.modes[1]).toMatch(/^tps: 3\d\d$/)
})

test('shows the exact speed and cache rate of the latest response', async ($, on) => {
  const engine = setup(on, 600)
  for await (const _ of $.turn.step(STEP));
  engine.cached = 0
  for await (const _ of $.turn.step(STEP));
  await $.ui.mount(PROPS)
  // 1240 tokens in 600 ms or a little more.
  expect(engine.modes[1]).toMatch(/^tps: (1[5-9]|20)\d\d · cache: 0%$/)
})

test('ignores subagents', async ($, on) => {
  const engine = setup(on, 300)
  for await (const _ of $.turn.step(STEP));
  engine.cached = 0
  for await (const _ of $.turn.step({ ...STEP, agentId: 'agent-1' }));
  await $.ui.mount(PROPS)
  expect(engine.modes[1]).toMatch(/ · cache: 90%$/)
})
