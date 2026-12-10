const { schema, timestamps, indexName } = require('../models/schema');

module.exports = {
  async up(query) {
    const tables = new Set(await query.showAllTables());
    for (const [name, { attributes, unique, indexes }] of Object.entries(schema)) {
      // MySQL DDL commits implicitly. Resume safely after a partially applied migration.
      if (!tables.has(name)) {
        await query.createTable(name, { ...attributes, ...timestamps }, { charset: 'utf8mb4', collate: 'utf8mb4_unicode_ci' });
      }
      const existing = new Set((await query.showIndex(name)).map(index => index.name));
      for (const [isUnique, groups] of [[true, unique], [false, indexes]]) {
        for (const columns of groups) {
          const index = indexName(name, columns, isUnique);
          if (!existing.has(index)) await query.addIndex(name, columns, { name: index, unique: isUnique });
        }
      }
    }
  },
  async down(query) {
    for (const name of Object.keys(schema).reverse()) await query.dropTable(name);
  },
};
