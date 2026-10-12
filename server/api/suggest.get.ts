import { suggest } from '../../core/query.ts'

export default defineEventHandler(event => suggest(String(getQuery(event).q ?? '')))
