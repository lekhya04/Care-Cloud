// A fresh database with the demo accounts for every test run.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'e2e.db');
fs.rmSync(file, { force: true });
process.env.DB_PATH = file;
process.env.PORT = '3100';
require('../src/seed');
require('../server');
