import { mapPoints } from '../../core/extras.ts'

export default defineEventHandler(event => mapPoints(getQuery(event)))
