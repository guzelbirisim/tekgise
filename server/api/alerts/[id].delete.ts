import { deleteAlert } from '../../../core/query.ts'

export default defineEventHandler(event => ({ ok: deleteAlert(deviceId(event), Number(getRouterParam(event, 'id'))) }))
