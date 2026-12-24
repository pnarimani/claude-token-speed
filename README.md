# token-speed

A Claude Code mod that shows output speed and prompt cache hit rate at the right end of the prompt footer, without taking a row of its own:

```
⏵⏵ auto mode on (shift+tab to cycle)                         tps: 109 · cache: 56%
```

- **tps**: output tokens per second. It is estimated from the visible text while a response streams, then replaced by the API's token count divided by the time from the first streamed piece to the last. Waiting for the first token and running tools don't count.
- **cache**: the share of the latest request's input tokens that came from the prompt cache.

Only the main conversation is measured, not subagents.

## Install

At the prompt of a terminal session:

```
/plugin install token-speed --marketplace pnarimani/claude-token-speed
```

From a shell:

```
claude plugin install token-speed --marketplace pnarimani/claude-token-speed
```

## Develop

```
claude --plugin-dir <this folder>
claude plugin test <this folder>
```
