const reply = (status, rows = [], retry) =>
  Response.json(rows, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...(retry ? { 'Retry-After': String(retry) } : {}),
    },
  })
export async function onRequest({ request, env }) {
  const url = new URL(request.url)
  if (request.method !== 'POST') return reply(405)
  if (
    request.headers.get('Origin') !== url.origin ||
    url.search ||
    !['sfbay.fanj.net', 'sf-bay-env-monitor.pages.dev'].includes(url.hostname)
  )
    return reply(403)
  if (
    !request.headers.get('Content-Type')?.startsWith('application/json') ||
    Number(request.headers.get('Content-Length') ?? Infinity) > 2048
  )
    return reply(400)
  let text
  try {
    text = (await request.json()).q
  } catch {
    return reply(400)
  }
  if (typeof text !== 'string' || text.length > 180 || text.trim().length < 2) return reply(400)
  try {
    const result = await env.SEARCH.getByName('nominatim.openstreetmap.org').search(text)
    return reply(result.status, result.rows, result.retry)
  } catch {
    return reply(503)
  }
}
