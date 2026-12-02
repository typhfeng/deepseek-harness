import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'scratch-lab'
export const inject = ['tools']

export function apply(ctx: Context) {
  // 1) Consumer role: a model-facing tool on ctx.tools.
  ctx.tools.register(defineTool({
    name: 'greet',
    description: 'Greet someone by name.',
    parameters: {
      name: { type: 'string', required: true, description: 'The name to greet' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      return `Hello, ${args.name}!`
    },
  }))

  // 2) Policy role: the reorderable pre-dispatch waterfall.
  ctx.on('tools/pre-execute', async (exec, next) => {
    console.error(`[scratch-lab] pre-execute ${exec.name}`)
    return next()
  })

  // 3) Observation role: the durable session log.
  ctx.on('session/event', (_session, event) => {
    if (event.type === 'tool/result' || event.type === 'turn/end') {
      console.error(`[scratch-lab] session event ${event.type}`)
    }
  })
}
