import { getHome } from '../../core/extras.ts'

export default defineEventHandler(event => getHome(String(getQuery(event).sehir ?? '').split(',').filter(Boolean)))
