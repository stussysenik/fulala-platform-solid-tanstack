// ============================================================================
// Reset the database: close any open handle, delete the SQLite file, then
// re-init the schema (via getDb()) and seed. Run with: npm run db:reset
// ============================================================================

import { existsSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { seedCoreData } from './seed.ts'
import { getDb, closeDb } from '../lib/db.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const dbPath = resolve(__dirname, '../../data/fulala.db')

// Close any open handle first, or the delete/recreate races the file.
closeDb()
if (existsSync(dbPath)) {
  rmSync(dbPath)
  console.log(`✓ Removed ${dbPath}`)
}

// getDb() creates a fresh file, applies the schema + migrations, then seed.
getDb()
seedCoreData()
closeDb()
console.log('✓ Database reset and seeded.')
