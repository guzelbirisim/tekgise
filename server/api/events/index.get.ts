import { paramsFromQuery, searchEvents } from '../../../core/query.ts'

export default defineEventHandler(event => searchEvents(paramsFromQuery(getQuery(event))))
