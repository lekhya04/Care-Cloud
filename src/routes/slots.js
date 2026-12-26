const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { registerMenu } = require('../menu');
const { isoDate, toMinutes, fromMinutes, at, isDate, isTime, getNow } = require('../time');

const router = express.Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'free',
    UNIQUE (doctor_id, date, start_time)
  )
`);

registerMenu(['doctor'], 'Set my slots', '/slots.html', 20);

// Doctor publishes working days, timings and breaks -> bookable slots.
router.post('/doctor/slots', requireAuth('doctor'), (req, res) => {
  const b = req.body || {};
  const slotMinutes = b.slotMinutes === undefined ? 30 : Number(b.slotMinutes);
  const daysAhead = b.daysAhead === undefined ? 7 : Number(b.daysAhead);
  const { days, startTime, endTime, breakStart, breakEnd, fromDate } = b;

  if (!Array.isArray(days) || days.length === 0 || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
    return res.status(400).json({ error: 'Please choose at least one working day.' });
  }
  if (!isTime(startTime) || !isTime(endTime) || toMinutes(endTime) <= toMinutes(startTime)) {
    return res.status(400).json({ error: 'Please give a valid start and end time (end after start).' });
  }
  if (!Number.isInteger(slotMinutes) || slotMinutes < 10 || slotMinutes > 120) {
    return res.status(400).json({ error: 'Consultation time must be between 10 and 120 minutes.' });
  }
  if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 30) {
    return res.status(400).json({ error: 'Publish for 1 to 30 days.' });
  }
  const hasBreak = Boolean(breakStart || breakEnd);
  if (hasBreak && (!isTime(breakStart) || !isTime(breakEnd) || toMinutes(breakEnd) <= toMinutes(breakStart))) {
    return res.status(400).json({ error: 'Please give a valid break (end after start).' });
  }
  if (fromDate !== undefined && !isDate(fromDate)) {
    return res.status(400).json({ error: 'Start date must look like 2026-12-25.' });
  }

  const now = getNow(req);
  const first = new Date(`${fromDate || isoDate(now)}T00:00:00`);
  const insert = db.prepare('INSERT OR IGNORE INTO slots (doctor_id, date, start_time, end_time) VALUES (?, ?, ?, ?)');
  let created = 0;
  let skipped = 0;

  for (let i = 0; i < daysAhead; i += 1) {
    const day = new Date(first);
    day.setDate(first.getDate() + i);
    if (!days.includes(day.getDay())) continue;
    const date = isoDate(day);

    for (let t = toMinutes(startTime); t + slotMinutes <= toMinutes(endTime); t += slotMinutes) {
      const overlapsBreak = hasBreak && t < toMinutes(breakEnd) && t + slotMinutes > toMinutes(breakStart);
      if (overlapsBreak) continue;
      if (at(date, fromMinutes(t)) <= now) continue; // never publish slots in the past
      const r = insert.run(req.user.id, date, fromMinutes(t), fromMinutes(t + slotMinutes));
      if (Number(r.changes) === 1) created += 1;
      else skipped += 1;
    }
  }

  res.status(201).json({ created, skipped });
});

// The doctor's own upcoming slots.
router.get('/doctor/slots', requireAuth('doctor'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, date, start_time AS startTime, end_time AS endTime, status
       FROM slots WHERE doctor_id = ? AND date >= ? ORDER BY date, start_time`
    )
    .all(req.user.id, isoDate(getNow(req)));
  res.json(rows.map((r) => ({ ...r })));
});

// The doctor can remove a free slot (to change a time: remove it and publish the new one).
router.delete('/doctor/slots/:id', requireAuth('doctor'), (req, res) => {
  const r = db
    .prepare("DELETE FROM slots WHERE id = ? AND doctor_id = ? AND status = 'free'")
    .run(Number(req.params.id), req.user.id);
  if (Number(r.changes) !== 1) {
    return res.status(409).json({ error: 'Only your own free slots can be removed.' });
  }
  res.json({ removed: true });
});

module.exports = router;
