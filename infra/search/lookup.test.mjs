import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookup } from './lookup.mjs'
import { onRequest } from '../../web/functions/api/place.js'

test('one provider budget across users, bursts, restarts, cache hits and expiry', async () => {
  let time = 10000,
    next = 0,
    calls = 0
  const slot = {
    read: () => next,
    write: (value) => {
      assert.equal(typeof value, 'number')
      next = value
    },
  }
  const upstream = async (url, options) => {
    calls++
    assert.equal(new URL(url).hostname, 'nominatim.openstreetmap.org')
    assert.equal(options.headers.Cookie, undefined)
    assert.equal(options.redirect, 'manual')
    return Response.json([])
  }
  const make = () => lookup(slot, upstream, () => time)
  const search = make()
  const [a, b] = await Promise.all([search('Ferry Building'), search('Oakland')])
  assert.equal(a.status, 200)
  assert.equal(b.status, 429)
  assert.equal((await search('  FERRY  building ')).status, 200)
  assert.equal((await make()('Berkeley')).status, 429)
  assert.equal(calls, 1)
  time += 1500
  assert.equal((await search('Oakland')).status, 200)
  time += 600000
  await search('Ferry Building')
  assert.equal(calls, 3)
})
test('provider cooldown and graceful unavailability', async () => {
  let ms = 0
  const slot = { read: () => ms, write: (value) => (ms = value) }
  const gate = lookup(
    slot,
    async () => new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
    () => 0,
  )
  assert.equal((await gate('Oakland')).retry, 120)
  assert.equal(ms, 120000)
  assert.deepEqual(
    await lookup(
      slot,
      async () => {
        throw Error()
      },
      () => ms,
    )('Oakland'),
    { status: 503 },
  )
})
test('same-origin POST only, bounded public queries and no HTTP caching', async () => {
  const origin = 'https://sfbay.fanj.net'
  let calls = 0
  const env = {
    SEARCH: {
      getByName: () => ({
        search: async () => {
          calls++
          return { status: 200, rows: [] }
        },
      }),
    },
  }
  const post = (q, from = origin) => {
    const body = JSON.stringify({ q })
    return onRequest({
      request: new Request(origin + '/api/place', {
        method: 'POST',
        headers: {
          origin: from,
          'content-type': 'application/json',
          'content-length': String(body.length),
        },
        body,
      }),
      env,
    })
  }
  assert.equal((await onRequest({ request: new Request(origin + '/api/place'), env })).status, 405)
  assert.equal((await post('Oakland', 'https://example.org')).status, 403)
  assert.equal((await post('a'.repeat(181))).status, 400)
  const res = await post('Ferry Building')
  assert.equal(res.status, 200)
  assert.match(res.headers.get('Cache-Control'), /no-store/)
  assert.equal(calls, 1)
})
