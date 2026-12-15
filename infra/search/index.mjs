import { DurableObject } from 'cloudflare:workers'
import { lookup } from './lookup.mjs'

// Bound only to the Pages application. No public worker route or telemetry.
export class SearchGate extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS throttle (id INTEGER PRIMARY KEY, until_ms INTEGER NOT NULL)')
    this.lookupPlace = lookup({
      read: () => sql.exec('SELECT until_ms FROM throttle WHERE id=1').toArray()[0]?.until_ms ?? 0,
      write: (ms) => sql.exec('INSERT OR REPLACE INTO throttle VALUES (1, ?)', ms),
    })
  }
  async search(text) {
    return this.lookupPlace(text)
  }
}
export default {
  fetch() {
    return new Response(null, { status: 404 })
  },
}
