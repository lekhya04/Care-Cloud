const fs = require('fs');
const path = require('path');
const express = require('express');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Every file in src/routes is mounted under /api automatically.
const routesDir = path.join(__dirname, 'routes');
for (const file of fs.readdirSync(routesDir).filter((f) => f.endsWith('.js')).sort()) {
  app.use('/api', require(path.join(routesDir, file)));
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

module.exports = app;
