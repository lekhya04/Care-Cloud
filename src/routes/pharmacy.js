const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { registerMenu } = require('../menu');
const { statusOf } = require('../dispensing');

const router = express.Router();

registerMenu(['pharmacist'], 'Prescription queue', '/pharmacy.html', 10);

// Remembers which prescriptions the pharmacy has already opened, so the rest can show a "new" label.
db.exec(`
  CREATE TABLE IF NOT EXISTS pharmacy_opened (
    prescription_id INTEGER PRIMARY KEY,
    opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

// The queue of the logged-in pharmacist: oldest first, so nobody waits longer than they should.
router.get('/pharmacy/queue', requireAuth('pharmacist'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.id, p.created_at AS createdAt, pt.name AS patientName, d.name AS doctorName,
              o.prescription_id IS NULL AS isNew
       FROM prescriptions p
       JOIN users pt ON pt.id = p.patient_id
       JOIN users d ON d.id = p.doctor_id
       LEFT JOIN pharmacy_opened o ON o.prescription_id = p.id
       WHERE p.pharmacy_id = ? ORDER BY p.id`
    )
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r, isNew: r.isNew === 1, status: statusOf(r.id) })));
});

// Full details. Opening a prescription removes its "new" label.
router.get('/pharmacy/queue/:id', requireAuth('pharmacist'), (req, res) => {
  const id = Number(req.params.id);
  const prescription = db
    .prepare(
      `SELECT p.id, p.notes, p.created_at AS createdAt, pt.name AS patientName,
              d.name AS doctorName, d.speciality AS speciality
       FROM prescriptions p
       JOIN users pt ON pt.id = p.patient_id
       JOIN users d ON d.id = p.doctor_id
       WHERE p.id = ? AND p.pharmacy_id = ?`
    )
    .get(id, req.user.id);
  if (!prescription) {
    return res.status(403).json({ error: 'Access denied. This prescription is not for your pharmacy.' });
  }

  db.prepare('INSERT OR IGNORE INTO pharmacy_opened (prescription_id) VALUES (?)').run(id);
  const items = db
    .prepare('SELECT medicine, dose, duration FROM prescription_items WHERE prescription_id = ? ORDER BY id')
    .all(id);
  res.json({ ...prescription, items: items.map((i) => ({ ...i })) });
});

module.exports = router;
