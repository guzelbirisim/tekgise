// Rebuilds the events on a thread of their own. It takes some seconds, in which the server would answer nobody.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { Worker } from 'node:worker_threads'
import { build } from './build.ts'

type Options = Parameters<typeof build>[0]
type Built = ReturnType<typeof build>

let queue: Promise<unknown> = Promise.resolve()
let waiting = 0
let writing: Promise<void> | null = null

/** One at a time, in the order asked for. */
export function rebuild(options: Options = {}): Promise<Built> {
  waiting++
  const mine = queue.then(() => onThread(options)).finally(() => { waiting-- })
  queue = mine.catch(() => {})
  return mine
}

/** For whoever stores listings: a rebuild works from the ones it read at its start, so they must not change under it. */
export async function settled() { while (waiting) await queue }

/** For visitors: only while the outcome is being stored does another write have to wait, and waiting here holds nobody else up. */
export async function writable() { while (writing) await writing }

async function onThread(options: Options): Promise<Built> {
  // The sources are deployed next to the built server. Without them the rebuild runs here, as it always did.
  const file = resolve('core/rebuild-worker.ts')
  if (!existsSync(file)) return build(options)
  let stored = () => {}
  try {
    return await new Promise<Built>((done, fail) => {
      const go = new Int32Array(new SharedArrayBuffer(4))
      const worker = new Worker(file, { workerData: { options, go } })
      worker.on('message', (m: { writing: true } | { built: Built }) => {
        if ('built' in m) return done(m.built)
        writing = new Promise((r) => { stored = () => { writing = null; r() } })
        Atomics.store(go, 0, 1)
        Atomics.notify(go, 0)
      })
      worker.on('error', fail)
      worker.on('exit', code => fail(new Error(`rebuild thread ended with ${code}`)))
    })
  }
  catch (e: any) {
    stored()
    console.error('rebuild thread failed, rebuilding here:', e?.message)
    return build(options)
  }
  finally { stored() }
}
