// The thread rebuild.ts starts.
import { parentPort, workerData } from 'node:worker_threads'
import { build } from './build.ts'
import { db } from './db.ts'

const { options, go } = workerData as { options: Parameters<typeof build>[0], go: Int32Array }
const built = build({
  ...options,
  // Say so before taking the database's write lock, and wait until it was heard.
  beforeWrite() {
    parentPort!.postMessage({ writing: true })
    Atomics.wait(go, 0, 0, 10_000)
  },
})
db().close()
parentPort!.postMessage({ built })
