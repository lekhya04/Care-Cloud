const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isDate, at, getNow } = require('../time');

const router = express.Router();

// Doctors a patient can choose from (optionally one speciality).
router.get('/doctors', requireAuth('patient'), (req, res) => {
  const speciality = req.query.speciality;
  const rows = speciality
    ? db.prepare("SELECT id, name, speciality FROM users WHERE role = 'doctor' AND speciality = ? ORDER BY name").all(speciality)
    : db.prepare("SELECT id, name, speciality FROM users WHERE role = 'doctor' ORDER BY name").all();
  res.json(rows.map((r) => ({ ...r })));
});

// Free slots of one doctor on one date.
router.get('/doctors/:id/slots', requireAuth('patient'), (req, res) => {
  const date = req.query.date;
  if (!isDate(date)) {
    return res.status(400).json({ error: 'Please choose a date.' });
  }
  const now = getNow(req);
  const rows = db
    .prepare(
      `SELECT id, date, start_time AS startTime, end_time AS endTime
       FROM slots WHERE doctor_id = ? AND date = ? AND status = 'free' ORDER BY start_time`
    )
    .all(Number(req.params.id), date)
    .filter((s) => at(s.date, s.startTime) > now);
  res.json(rows.map((r) => ({ ...r })));
});

module.exports = router;
