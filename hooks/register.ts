import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Figures } from '../types'

const NONE: Figures = { tps: null, cache: null }
const figures = atom({ plugin: 'token-speed', key: 'figures' } as const, NONE)

// Only for the live estimate; the final figure uses the API's own count.
const CHARS_PER_TOKEN = 3
const LIVE_EVERY_MS = 500
// Shorter than this, a rate is noise.
const MIN_TIMED_MS = 200

const label = ({ tps, cache }: Figures) =>
  [tps !== null && `tps: ${tps}`, cache !== null && `cache: ${cache}%`].filter(Boolean).join(' · ')

const rate = (tokens: number, ms: number) => Math.round((tokens * 1000) / ms)

export const register: Register = on => {
  on('session.start', ($, e, next) => {
    // Version 0.1 pinned a line above the footer; a reload would leave it there.
    $.ui.status(undefined)
    return next(e)
  })

  // The right end of the footer row, beside the permission mode: takes no row of its own.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const text = label(await read($, figures))
    return next(text ? { ...e, props: { ...e.props, modes: [...e.props.modes, text] } } : e)
  })

  on('turn.step', async function* ($, e, next) {
    // Subagents run alongside the main conversation and would fight over the figures.
    if (e.agentId !== undefined) return yield* next(e)

    const before = await read($, figures)
    // The first piece of any kind: hidden thinking sends no text, but its time counts.
    let firstAt = 0
    let lastAt = 0
    // The live estimate only sees visible text, so it is timed from there.
    let visibleAt = 0
    let shownAt = 0
    let chars = 0
    let isDone = false

    try {
      const stream = next(e)
      let step = await stream.next()
      while (!step.done) {
        const chunk = step.value
        lastAt = Date.now()
        firstAt ||= lastAt
        if (chunk.kind === 'text' || chunk.kind === 'thinking') chars += chunk.text.length
        else if (chunk.kind === 'input') chars += chunk.json.length

        if (chars > 0) visibleAt ||= lastAt
        const ms = lastAt - visibleAt
        if (chars > 0 && ms >= LIVE_EVERY_MS && lastAt - shownAt >= LIVE_EVERY_MS) {
          shownAt = lastAt
          const tps = rate(chars / CHARS_PER_TOKEN, ms)
          await update($, figures, f => ({ ...f, tps }))
        }
        yield chunk
        step = await stream.next()
      }

      const result = step.value
      const usage = result.usage
      if (usage && firstAt > 0) {
        const ms = lastAt - firstAt
        const cached = usage.cache_read_input_tokens
        const input = cached + usage.cache_creation_input_tokens + usage.input_tokens
        await update($, figures, () => ({
          tps: ms >= MIN_TIMED_MS ? rate(usage.output_tokens, ms) : before.tps,
          cache: input > 0 ? Math.round((100 * cached) / input) : before.cache,
        }))
        isDone = true
      }
      return result
    } finally {
      // Interrupted or failed: put the last finished figures back.
      if (!isDone && shownAt > 0) await update($, figures, () => before)
    }
  })
}
