import type { CallResult } from '../ipc/client'

/** Share a list read and retry if a mutation overtakes its response. */
export function createSnapshotReader<T>(apply: (snapshot: T) => void) {
  let revision = 0
  let pending: Promise<CallResult<T>> | undefined

  function invalidate(): void {
    revision++
  }

  async function readLatest(fetch: () => Promise<CallResult<T>>): Promise<CallResult<T>> {
    for (;;) {
      const started = revision
      const result = await fetch()
      if (started !== revision)
        continue
      if (result.ok)
        apply(result.value)
      return result
    }
  }

  function read(fetch: () => Promise<CallResult<T>>, afterChange = false): Promise<CallResult<T>> {
    if (afterChange)
      invalidate()
    pending ??= readLatest(fetch).finally(() => {
      pending = undefined
    })
    return pending
  }

  return { invalidate, read }
}
