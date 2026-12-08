import { DatabaseSync } from 'node:sqlite'

export function createDB(path = ':memory:') {
  const database = new DatabaseSync(path)
  database.exec('PRAGMA busy_timeout = 5000')
  function prepare(sql, values = []) {
    const statement = database.prepare(sql)
    return {
      bind(...args) { return prepare(sql, args) },
      async first() { return statement.get(...values) ?? null },
      async run() { return { meta: { changes: statement.run(...values).changes } } }
    }
  }
  return { prepare, close() { database.close() } }
}
