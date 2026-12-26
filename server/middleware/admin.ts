// Lets a page ask whether whoever opens it may make corrections.
export default defineEventHandler((event) => { event.context.admin = isAdmin(event) })
