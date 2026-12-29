const { Pool } = require('pg');
const { loadConfig } = require('./config');

function createPool(config = loadConfig()) {
  return new Pool(config.database);
}

module.exports = { createPool };
