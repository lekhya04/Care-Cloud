const db = require('./db');

db.exec(`
  CREATE TABLE IF NOT EXISTS dispensed_items (
    item_id INTEGER PRIMARY KEY,
    pharmacist_id INTEGER NOT NULL,
    dispensed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// The medicines of a prescription, each with a dispensed yes/no.
function itemsOf(prescriptionId) {
  return db
    .prepare(
      `SELECT i.id, i.medicine, i.dose, i.duration, d.item_id IS NOT NULL AS dispensed
       FROM prescription_items i LEFT JOIN dispensed_items d ON d.item_id = i.id
       WHERE i.prescription_id = ? ORDER BY i.id`
    )
    .all(prescriptionId)
    .map((i) => ({ ...i, dispensed: i.dispensed === 1 }));
}

// pending -> partly dispensed -> dispensed
function statusOf(prescriptionId) {
  const items = itemsOf(prescriptionId);
  const done = items.filter((i) => i.dispensed).length;
  if (done === 0) return 'pending';
  return done === items.length ? 'dispensed' : 'partly dispensed';
}

module.exports = { itemsOf, statusOf };
