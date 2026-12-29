const express = require('express');
const db = require('../db');
const events = require('../events');
const { requireAuth } = require('../middleware/auth');
const { registerMenu } = require('../menu');
const { statusOf } = require('../dispensing');

const router = express.Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL,
    doctor_id INTEGER NOT NULL,
    patient_id INTEGER NOT NULL,
    pharmacy_id INTEGER NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'signed',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS prescription_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER NOT NULL,
    medicine TEXT NOT NULL,
    dose TEXT NOT NULL,
    duration TEXT NOT NULL
  );
`);

registerMenu(['doctor'], 'Write prescription', '/prescribe.html', 40);
registerMenu(['patient'], 'My prescriptions', '/prescriptions.html', 40);

// Pharmacies a doctor / patient can choose from.
router.get('/pharmacies', requireAuth('doctor', 'patient'), (req, res) => {
  const rows = db
    .prepare("SELECT id, pharmacy_name AS name FROM users WHERE role = 'pharmacist' ORDER BY pharmacy_name")
    .all();
  res.json(rows.map((r) => ({ ...r })));
});

function load(prescriptionId) {
  const p = db
    .prepare(
      `SELECT p.id, p.appointment_id AS appointmentId, p.notes, p.status, p.created_at AS createdAt,
              d.name AS doctorName, d.speciality AS speciality, pt.name AS patientName,
              ph.pharmacy_name AS pharmacyName
       FROM prescriptions p
       JOIN users d ON d.id = p.doctor_id
       JOIN users pt ON pt.id = p.patient_id
       JOIN users ph ON ph.id = p.pharmacy_id
       WHERE p.id = ?`
    )
    .get(prescriptionId);
  const items = db
    .prepare('SELECT medicine, dose, duration FROM prescription_items WHERE prescription_id = ? ORDER BY id')
    .all(prescriptionId)
    .map((i) => ({ ...i }));
  return { ...p, items, dispenseStatus: statusOf(prescriptionId) };
}

// Only the treating doctor of an appointment can write the prescription for it.
router.post('/prescriptions', requireAuth('doctor'), (req, res) => {
  const { appointmentId, pharmacyId, items, notes } = req.body || {};

  if (!Number.isInteger(appointmentId) || !Number.isInteger(pharmacyId)) {
    return res.status(400).json({ error: 'Please choose the appointment and a pharmacy.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Add at least one medicine.' });
  }
  const clean = items.map((i) => ({
    medicine: String((i && i.medicine) || '').trim(),
    dose: String((i && i.dose) || '').trim(),
    duration: String((i && i.duration) || '').trim(),
  }));
  if (clean.some((i) => !i.medicine || !i.dose || !i.duration)) {
    return res.status(400).json({ error: 'Each medicine needs a name, a dose and a duration.' });
  }

  const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointmentId);
  if (!appt || appt.doctor_id !== req.user.id) {
    return res.status(403).json({ error: 'Access denied. You can only prescribe for your own appointments.' });
  }
  const pharmacy = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'pharmacist'").get(pharmacyId);
  if (!pharmacy) {
    return res.status(400).json({ error: 'That pharmacy does not exist.' });
  }

  const info = db
    .prepare('INSERT INTO prescriptions (appointment_id, doctor_id, patient_id, pharmacy_id, notes) VALUES (?, ?, ?, ?, ?)')
    .run(appointmentId, req.user.id, appt.patient_id, pharmacyId, notes ? String(notes).trim() : null);
  const id = Number(info.lastInsertRowid);
  const add = db.prepare('INSERT INTO prescription_items (prescription_id, medicine, dose, duration) VALUES (?, ?, ?, ?)');
  clean.forEach((i) => add.run(id, i.medicine, i.dose, i.duration));
  db.prepare("UPDATE appointments SET status = 'completed' WHERE id = ?").run(appointmentId);

  const prescription = load(id);
  events.emit('prescription.signed', prescription);
  res.status(201).json(prescription);
});

// The patient's own prescriptions.
router.get('/prescriptions/mine', requireAuth('patient'), (req, res) => {
  const ids = db.prepare('SELECT id FROM prescriptions WHERE patient_id = ? ORDER BY id DESC').all(req.user.id);
  res.json(ids.map((r) => load(r.id)));
});

// The doctor's own appointments that still have no prescription.
router.get('/doctor/pending-prescriptions', requireAuth('doctor'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, s.date, s.start_time AS startTime, u.name AS patientName
       FROM appointments a
       JOIN slots s ON s.id = a.slot_id
       JOIN users u ON u.id = a.patient_id
       WHERE a.doctor_id = ? AND a.id NOT IN (SELECT appointment_id FROM prescriptions)
       ORDER BY s.date, s.start_time`
    )
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r })));
});

// One prescription: its doctor, its patient or the chosen pharmacist.
router.get('/prescriptions/:id', requireAuth(), (req, res) => {
  const row = db.prepare('SELECT * FROM prescriptions WHERE id = ?').get(Number(req.params.id));
  const allowed = row && [row.doctor_id, row.patient_id, row.pharmacy_id].includes(req.user.id);
  if (!allowed) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  res.json(load(row.id));
});

module.exports = router;
