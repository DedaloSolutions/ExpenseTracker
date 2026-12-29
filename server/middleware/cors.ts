/**
 * Permette di sincronizzarsi anche a un'app web ospitata altrove. È sicuro perché
 * l'accesso dipende dal token, mai dai cookie. L'amministrazione resta esclusa.
 */
export default defineEventHandler((event) => {
  if (!/^\/api\/(time|pair|device|sync)\b/.test(event.path))
    return

  if (handleCors(event, {
    origin: '*',
    methods: ['GET', 'POST', 'DELETE'],
    allowHeaders: ['Authorization', 'Content-Type'],
    preflight: { statusCode: 204 }
  }))
    return null
})
