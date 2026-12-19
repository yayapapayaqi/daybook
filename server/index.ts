import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import * as webpush from 'web-push'
import { createApp } from './app.ts'
import { keep, openDb, serverSecret } from './db.ts'
import { sendDue } from './reminders.ts'

if (existsSync('.env')) process.loadEnvFile('.env')
const { PORT = '8787', DATABASE = 'data/daybook.db', GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SPOTIFY_CLIENT_ID, PUBLIC_URL } = process.env
mkdirSync(dirname(resolve(DATABASE)), { recursive: true })
const db = openDb(DATABASE)

// The key pair that identifies this server to push services. Made once, kept in the database.
const vapid = JSON.parse(keep(db, 'vapid', () => JSON.stringify(webpush.generateVAPIDKeys()))) as { publicKey: string; privateKey: string }
const vapidDetails = { subject: PUBLIC_URL?.startsWith('https://') ? PUBLIC_URL : 'mailto:admin@example.com', ...vapid }

const app = createApp({
  db, secret: serverSecret(db), publicUrl: PUBLIC_URL || undefined,
  google: GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } : undefined,
  spotifyClientId: SPOTIFY_CLIENT_ID || undefined, vapidPublicKey: vapid.publicKey,
})
app.use('*', async (c, next) => {
  await next()
  c.header('cache-control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
})
app.use('*', serveStatic({ root: './dist' }))

setInterval(() => void sendDue(db, (d) =>
  webpush.sendNotification({ endpoint: d.endpoint, keys: JSON.parse(d.keys) }, '', { vapidDetails, TTL: 7200, urgency: 'high' })), 20_000)

serve({ fetch: app.fetch, port: Number(PORT) }, (i) => console.log(`Daybook is running at http://localhost:${i.port}`))
