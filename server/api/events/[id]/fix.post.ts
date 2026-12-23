import { mergeEvents, setCategory, splitSeller } from '../../../../core/admin.ts'

// One endpoint for the three corrections an event page offers.
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = getRouterParam(event, 'id')!
  const body = await bodyOf(event)
  if (body.action === 'split' && body.source) {
    const result = await splitSeller(id, body.source)
    if (!result) throw createError({ statusCode: 400, message: 'Bu satıcı bu etkinlikten ayrılamıyor' })
    return result
  }
  if (body.action === 'merge' && body.other) {
    const result = await mergeEvents(id, body.other)
    if (!result) throw createError({ statusCode: 400, message: 'Bu iki etkinlik birleştirilemiyor' })
    return result
  }
  if (body.action === 'category' && body.cat) {
    if (!setCategory(id, body.cat, body.sub ?? null)) throw createError({ statusCode: 400, message: 'Kategori değiştirilemedi' })
    return { id }
  }
  throw createError({ statusCode: 400, message: 'Geçersiz düzeltme' })
})
