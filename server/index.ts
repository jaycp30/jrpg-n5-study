import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type Context } from 'hono'
import { compress } from 'hono/compress'
import { etag } from 'hono/etag'

const gameFiles = fileURLToPath(new URL('../dist', import.meta.url))
if (!existsSync(gameFiles)) {
  console.error('dist/ is missing. Run "npm run build" first.')
  process.exit(1)
}

const app = new Hono()
app.get('/healthz', (c) => c.text('ok'))
app.use(compress())
app.use(etag())

/** Tells the browser how long it may keep a file. */
function onFound(path: string, c: Context): void {
  // Names in /assets/ contain a hash, so a changed file has a new name. For the rest, the browser asks each time.
  c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
  // Without this, etag() would read every file, and give each part of a sound file a different tag.
  const { size, mtimeMs } = statSync(path)
  c.header('ETag', `W/"${size}-${Math.round(mtimeMs)}"`)
}

// A story folder can be mounted next to the server. Without one, the game shows the town.
const appFolder = fileURLToPath(new URL('..', import.meta.url))
if (existsSync(`${appFolder}/story/story.json`)) app.use('/story/*', serveStatic({ root: appFolder, onFound }))
else app.get('/story/story.json', (c) => c.body(null, 204))
app.use('*', serveStatic({ root: gameFiles, onFound }))

// Only this Mac can connect by default. The container sets HOST=0.0.0.0.
const server = serve(
  { fetch: app.fetch, hostname: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8080) },
  ({ address, port }) => console.log(`Listening on http://${address}:${port}`),
)

/** Docker kills the container after 10 seconds, so downloads get less than that to finish. */
const SHUTDOWN_TIME = 5000

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), SHUTDOWN_TIME)
  })
}
