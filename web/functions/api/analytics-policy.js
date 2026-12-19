// The browser needs a default, never a country code, IP or precise location.
// Only Cloudflare's request metadata can enable the regional default.
export function onRequest({ request }) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'CDN-Cache-Control': 'no-store',
    'Cloudflare-CDN-Cache-Control': 'no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
  }
  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })
  }
  const url = new URL(request.url)
  const blocked =
    url.origin !== 'https://sfbay.fanj.net' ||
    url.search !== '' ||
    request.headers.get('Sec-GPC') === '1' ||
    request.headers.get('DNT') === '1'
  const mode = blocked ? 'blocked' : request.cf?.country === 'US' ? 'on' : 'off'
  return Response.json({ mode }, { headers })
}
