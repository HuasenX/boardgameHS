import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'

// Keep the same transactional boundary as D1, including the event snapshot.
export function openDatabase(filename) {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000')
  const dir = new URL('../drizzle/',import.meta.url)
  db.exec('CREATE TABLE IF NOT EXISTS migrations(file TEXT PRIMARY KEY)')
  for (const file of readdirSync(dir).filter(x => x.endsWith('.sql')).sort()) {
    if (db.prepare('SELECT file FROM migrations WHERE file=?').get(file)) continue
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(readFileSync(new URL(file,dir),'utf8'))
      db.prepare('INSERT INTO migrations VALUES(?)').run(file)
      db.exec('COMMIT')
    } catch(e) { db.exec('ROLLBACK'); throw e }
  }
  return {
    db,
    prepare(query) {
      const statement=db.prepare(query)
      return {bind(...args){
        return {
          first:()=>statement.get(...args) ?? null,
          all:()=>({results:statement.all(...args)}),
          run:()=>({meta:statement.run(...args)}),
          execute(){return statement.columns().length ? this.all() : this.run()}
        }
      }}
    },
    batch(jobs){
      db.exec('BEGIN IMMEDIATE')
      try {
        const output=jobs.map(job=>job.execute())
        db.exec('COMMIT')
        return output
      } catch(e) { db.exec('ROLLBACK'); throw e }
    }
  }
}
