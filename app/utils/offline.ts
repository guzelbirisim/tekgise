// True when a fetch failed because there was no connection, not because the thing is gone: no answer at all,
// or the service worker's 503 for an answer it never kept.
export const unreachable = (e: { statusCode?: number } | null | undefined) => !!e && (e.statusCode == null || e.statusCode === 503)
