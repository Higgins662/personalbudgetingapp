/**
 * Enough of the supabase-js query builder, on top of the test Postgres, to
 * run the app's own data code against the real schema. Results come back the
 * way PostgREST sends them: dates as 'YYYY-MM-DD', numerics as numbers,
 * errors returned rather than thrown, and at most `maxRows` rows per select.
 */
const json = v => (v && typeof v === 'object' ? JSON.stringify(v) : v)

class Query {
  constructor(db, table, maxRows) { Object.assign(this, { db, table, maxRows, where: [], args: [], op: 'select', cols: '*' }) }
  arg(v) { this.args.push(json(v)); return `$${this.args.length}` }
  select(cols = '*') { if (this.op === 'select') this.cols = cols; else this.returning = cols; return this }
  insert(rows) { this.op = 'insert'; this.rows = [rows].flat(); return this }
  upsert(rows, opts = {}) { this.insert(rows); this.conflict = opts; return this }
  update(fields) { this.op = 'update'; this.fields = fields; return this }
  delete() { this.op = 'delete'; return this }
  cmp(col, sign, v) { this.where.push(`${col} ${sign} ${this.arg(v)}`); return this }
  eq(c, v) { return this.cmp(c, '=', v) }
  neq(c, v) { return this.cmp(c, '<>', v) }
  gt(c, v) { return this.cmp(c, '>', v) }
  gte(c, v) { return this.cmp(c, '>=', v) }
  lte(c, v) { return this.cmp(c, '<=', v) }
  in(c, vs) { this.where.push(vs.length ? `${c} IN (${vs.map(v => this.arg(v)).join(', ')})` : 'false'); return this }
  order(c, { ascending = true } = {}) { (this.orders ??= []).push(`${c} ${ascending ? 'ASC' : 'DESC'}`); return this }
  limit(n) { this.lim = n; return this }
  range(a, b) { this.offset = a; this.lim = b - a + 1; return this }
  single() { this.one = 'single'; return this }
  maybeSingle() { this.one = 'maybe'; return this }

  sql() {
    const where = this.where.length ? ` WHERE ${this.where.join(' AND ')}` : ''
    const ret = this.returning ? ` RETURNING ${this.returning}` : ''
    if (this.op === 'delete') return `DELETE FROM ${this.table}${where}${ret}`
    if (this.op === 'update') {
      const set = Object.entries(this.fields).map(([k, v]) => `${k} = ${this.arg(v)}`).join(', ')
      return `UPDATE ${this.table} SET ${set}${where}${ret}`
    }
    if (this.op === 'insert') {
      const cols = [...new Set(this.rows.flatMap(Object.keys))]
      const values = this.rows.map(r => `(${cols.map(c => (r[c] === undefined ? 'DEFAULT' : this.arg(r[c]))).join(', ')})`)
      const c = this.conflict
      const on = !c ? '' : ` ON CONFLICT (${c.onConflict}) DO ` + (c.ignoreDuplicates ? 'NOTHING'
        : `UPDATE SET ${cols.map(k => `${k} = EXCLUDED.${k}`).join(', ')}`)
      return `INSERT INTO ${this.table} (${cols.join(', ')}) VALUES ${values.join(', ')}${on}${ret}`
    }
    const lim = Math.min(this.lim ?? this.maxRows, this.maxRows)
    return `SELECT ${this.cols} FROM ${this.table}${where}${this.orders ? ` ORDER BY ${this.orders.join(', ')}` : ''} LIMIT ${lim} OFFSET ${this.offset ?? 0}`
  }
  async then(resolve, reject) {
    try {
      const { rows } = await this.db.query(`WITH q AS (${this.sql()}) SELECT to_jsonb(q) AS r FROM q`.replace(
        /^WITH q AS \(((?:UPDATE|DELETE|INSERT)(?![\s\S]*RETURNING)[\s\S]*)\) SELECT to_jsonb\(q\) AS r FROM q$/, '$1'), this.args)
      const data = rows.map(r => r.r)
      if (this.one === 'single' && data.length !== 1) return resolve({ data: null, error: { message: `expected 1 row, got ${data.length}` } })
      resolve({ data: this.one ? data[0] ?? null : (this.op === 'select' || this.returning ? data : null), error: null })
    } catch (e) { resolve({ data: null, error: { message: e.message } }) }
  }
}

export function makeClient(db, { maxRows = 1000 } = {}) {
  return {
    from: table => new Query(db, table, maxRows),
    async rpc(fn, args = {}) {
      const keys = Object.keys(args)
      try {
        const { rows } = await db.query(
          `SELECT ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) AS r`, keys.map(k => args[k]))
        return { data: rows[0]?.r ?? null, error: null }
      } catch (e) { return { data: null, error: { message: e.message } } }
    },
  }
}
