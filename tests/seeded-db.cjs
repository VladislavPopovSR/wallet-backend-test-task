const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

module.exports = async function createSeededDb() {
  const db = new PGlite();
  const root = join(__dirname, '../prisma/migrations');
  const migrations = readdirSync(root)
    .filter((name) => /^\d+_/.test(name))
    .sort();
  for (const name of migrations) {
    await db.exec(readFileSync(join(root, name, 'migration.sql'), 'utf8'));
  }
  return db;
};
