// A small forward proxy for the home PC. A server whose address the sellers refuse can send its seller
// requests through this, over the private Tailscale network, so they leave from the home connection.
//
//   node scripts/home-proxy.mjs [tailscale-ip] [port]
//
// It only listens on the address you give it (never on the public interface) and only connects to the sellers.
import net from 'node:net'

const [host = '127.0.0.1', port = '8899'] = process.argv.slice(2)
const ALLOWED = /(^|\.)(biletix\.com|bubilet\.com\.tr|passo\.com\.tr|biletinial\.com|biletimgo\.com|mobilet\.com|bugece\.co|issanat\.com\.tr|musicbrainz\.org|ipify\.org)$/

const server = net.createServer((client) => {
  client.once('data', (head) => {
    const [method, target] = head.toString('latin1').split('\r\n')[0].split(' ')
    const [name, targetPort = '443'] = (target ?? '').split(':')
    if (method !== 'CONNECT' || !ALLOWED.test(name)) {
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n')
      return
    }
    const upstream = net.connect(Number(targetPort), name, () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      upstream.pipe(client)
      client.pipe(upstream)
    })
    upstream.on('error', () => client.destroy())
    client.on('error', () => upstream.destroy())
  })
  client.on('error', () => {})
})

server.listen(Number(port), host, () => console.log(`home proxy listening on ${host}:${port}`))
