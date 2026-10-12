// Run on a PC at home. Refreshes the sellers that refuse the server's address by lending it this PC's connection
// for the length of one refresh, then closing everything again.
//
// How: a small forward proxy listens on this PC (localhost only, seller domains only). An SSH session to the
// server carries a reverse tunnel to it, and in that same session the server runs its refresh for those sellers
// with TEKGISE_RELAY pointed at the tunnel. When the refresh ends, the session, the tunnel and the proxy go away.
//
//   node scripts/home-refresh.mjs            # run if the last successful run is over 20 hours old
//   node scripts/home-refresh.mjs --force    # run now
//
// Settings (environment): TEKGISE_SSH (default below), TEKGISE_HOME_SELLERS, TEKGISE_HOME_MAX.
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SSH = (process.env.TEKGISE_SSH ?? '-J root@100.80.212.21 root@10.0.0.30').split(' ')
const SELLERS = process.env.TEKGISE_HOME_SELLERS ?? 'passo,bubilet,biletimgo'
const MAX = process.env.TEKGISE_HOME_MAX ?? '400'
const PORT = 8899
const stamp = join(root, 'data', 'home-refresh.last')
const logFile = join(root, 'data', 'home-refresh.log')
const ALLOWED = /(^|\.)(bubilet\.com\.tr|passo\.com\.tr|biletimgo\.com)$/

mkdirSync(join(root, 'data'), { recursive: true })
const log = (line) => { const text = `${new Date().toISOString()} ${line}\n`; process.stdout.write(text); appendFileSync(logFile, text) }

if (!process.argv.includes('--force') && existsSync(stamp) && Date.now() - Number(readFileSync(stamp, 'utf8')) < 20 * 3600e3) {
  log('skipped: last run is under 20 hours old')
  process.exit(0)
}

// The proxy: CONNECT only, to the blocked sellers only, reachable from this machine only.
const proxy = net.createServer((client) => {
  client.once('data', (head) => {
    const [method, target] = head.toString('latin1').split('\r\n')[0].split(' ')
    const [name, port = '443'] = (target ?? '').split(':')
    if (method !== 'CONNECT' || !ALLOWED.test(name)) return client.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    const upstream = net.connect(Number(port), name, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      upstream.pipe(client)
      client.pipe(upstream)
    })
    upstream.on('error', () => client.destroy())
    client.on('error', () => upstream.destroy())
  })
  client.on('error', () => {})
})
await new Promise((resolve, reject) => proxy.once('error', reject).listen(PORT, '127.0.0.1', resolve))

const remote = `cd /opt/tekgise && TEKGISE_RELAY=http://127.0.0.1:${PORT} TEKGISE_ONLY=${SELLERS} node --disable-warning=ExperimentalWarning core/cli.ts all ${MAX}`
log(`refreshing ${SELLERS} on the server through this connection`)
const ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=30', '-o', 'StrictHostKeyChecking=accept-new', '-R', `${PORT}:127.0.0.1:${PORT}`, ...SSH, remote], { stdio: ['ignore', 'pipe', 'pipe'] })
for (const stream of [ssh.stdout, ssh.stderr]) stream.on('data', chunk => appendFileSync(logFile, chunk))
const code = await new Promise(resolve => ssh.on('close', resolve))
proxy.close()
if (code === 0) writeFileSync(stamp, String(Date.now()))
log(code === 0 ? 'done' : `failed (ssh exit ${code}); see ${logFile}`)
process.exit(code ?? 1)
