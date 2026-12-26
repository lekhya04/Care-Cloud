const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { registerMenu } = require('../menu');
const { at, getNow } = require('../time');

const router = express.Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS video_rooms (
    appointment_id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE
  )
`);

registerMenu(['patient', 'doctor'], 'Video consultation', '/video.html', 30);

const OPENS_BEFORE_MIN = 10; // the room opens 10 minutes before the slot starts

// Each appointment gets its own unpredictable room code, created the first time it is needed.
function roomCode(appointmentId) {
  const row = db.prepare('SELECT code FROM video_rooms WHERE appointment_id = ?').get(appointmentId);
  if (row) return row.code;
  const code = crypto.randomBytes(8).toString('hex');
  db.prepare('INSERT INTO video_rooms (appointment_id, code) VALUES (?, ?)').run(appointmentId, code);
  return code;
}

// Only the patient and the doctor of this appointment, and only around the appointment time.
router.get('/appointments/:id/video', requireAuth('patient', 'doctor'), (req, res) => {
  const a = db
    .prepare(
      `SELECT a.id, a.patient_id, a.doctor_id, a.status, s.date, s.start_time, s.end_time
       FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.id = ?`
    )
    .get(Number(req.params.id));

  if (!a || (a.patient_id !== req.user.id && a.doctor_id !== req.user.id)) {
    return res.status(403).json({ error: 'Access denied. This is not your appointment.' });
  }

  const start = at(a.date, a.start_time);
  const end = at(a.date, a.end_time);
  const opensAt = new Date(start.getTime() - OPENS_BEFORE_MIN * 60000);
  const now = getNow(req);

  if (now < opensAt) {
    return res.status(403).json({ error: 'The video room is not open yet.', opensAt: opensAt.toISOString() });
  }
  if (now > end) {
    return res.status(403).json({ error: 'This appointment time has ended.' });
  }

  res.json({ appointmentId: a.id, link: `https://meet.jit.si/CareCloud-${roomCode(a.id)}`, closesAt: end.toISOString() });
});

module.exports = router;
