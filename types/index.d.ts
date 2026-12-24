/** Speed and cache hit rate of the latest main-conversation response. */
export type Figures = { tps: number | null; cache: number | null }

declare module 'claude-code' {
  interface PluginState {
    'token-speed': { figures: Figures }
  }
}
