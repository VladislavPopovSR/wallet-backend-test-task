const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

module.exports = async function createSeededDb() {
  const db = new PGlite();
  await migrate((sql) => db.exec(sql));
  return db;
};

async function migrate(execute) {
  const root = join(__dirname, '../prisma/migrations');
  const migrations = readdirSync(root)
    .filter((name) => /^\d+_/.test(name))
    .sort();
  for (const name of migrations) {
    await execute(readFileSync(join(root, name, 'migration.sql'), 'utf8'));
  }
}

module.exports.migrate = migrate;
