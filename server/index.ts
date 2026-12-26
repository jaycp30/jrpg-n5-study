import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'

const gameFiles = fileURLToPath(new URL('../dist', import.meta.url))
if (!existsSync(gameFiles)) {
  console.error('dist/ is missing. Run "npm run build" first.')
  process.exit(1)
}

const app = new Hono()
app.get('/healthz', (c) => c.text('ok'))
app.use('*', serveStatic({ root: gameFiles }))

// Only this Mac can connect by default. The container sets HOST=0.0.0.0.
const server = serve(
  { fetch: app.fetch, hostname: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8080) },
  ({ address, port }) => console.log(`Listening on http://${address}:${port}`),
)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
