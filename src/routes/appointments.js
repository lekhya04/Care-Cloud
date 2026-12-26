const express = require('express');
const db = require('../db');
const events = require('../events');
const { requireAuth } = require('../middleware/auth');
const { registerMenu } = require('../menu');
const { at, getNow } = require('../time');

const router = express.Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_id INTEGER NOT NULL UNIQUE,
    patient_id INTEGER NOT NULL,
    doctor_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'booked',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

registerMenu(['patient'], 'Book appointment', '/book.html', 10);

// Patient books a free slot. One slot can only ever have one booking.
router.post('/appointments', requireAuth('patient'), (req, res) => {
  const slotId = Number((req.body || {}).slotId);
  if (!Number.isInteger(slotId)) {
    return res.status(400).json({ error: 'Please choose a time slot.' });
  }

  const slot = db.prepare('SELECT * FROM slots WHERE id = ?').get(slotId);
  if (!slot) {
    return res.status(404).json({ error: 'That slot does not exist.' });
  }
  if (at(slot.date, slot.start_time) <= getNow(req)) {
    return res.status(400).json({ error: 'That slot has already started. Please choose another one.' });
  }

  // Only one request can change a slot from "free" to "booked".
  const taken = db.prepare("UPDATE slots SET status = 'booked' WHERE id = ? AND status = 'free'").run(slotId);
  if (Number(taken.changes) !== 1) {
    return res.status(409).json({ error: 'Sorry, this slot was just booked. Please choose another one.' });
  }

  const info = db
    .prepare('INSERT INTO appointments (slot_id, patient_id, doctor_id) VALUES (?, ?, ?)')
    .run(slotId, req.user.id, slot.doctor_id);
  const doctor = db.prepare('SELECT name, speciality FROM users WHERE id = ?').get(slot.doctor_id);

  const appointment = {
    id: Number(info.lastInsertRowid),
    doctorId: slot.doctor_id,
    doctorName: doctor.name,
    speciality: doctor.speciality,
    date: slot.date,
    startTime: slot.start_time,
    endTime: slot.end_time,
    status: 'booked',
  };
  events.emit('appointment.booked', appointment);
  res.status(201).json(appointment);
});

// The patient's own appointments.
router.get('/appointments/mine', requireAuth('patient'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.status, s.date, s.start_time AS startTime, s.end_time AS endTime,
              u.name AS doctorName, u.speciality AS speciality
       FROM appointments a
       JOIN slots s ON s.id = a.slot_id
       JOIN users u ON u.id = a.doctor_id
       WHERE a.patient_id = ? ORDER BY s.date, s.start_time`
    )
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r })));
});

// The doctor's own appointments (who has booked with me).
router.get('/doctor/appointments', requireAuth('doctor'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.id, a.status, s.date, s.start_time AS startTime, s.end_time AS endTime,
              u.name AS patientName
       FROM appointments a
       JOIN slots s ON s.id = a.slot_id
       JOIN users u ON u.id = a.patient_id
       WHERE a.doctor_id = ? ORDER BY s.date, s.start_time`
    )
    .all(req.user.id);
  res.json(rows.map((r) => ({ ...r })));
});

module.exports = router;
