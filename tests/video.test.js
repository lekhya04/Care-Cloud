process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');

const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
const asha = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
const ravi = makeUser({ name: 'Ravi Kumar', email: 'ravik@example.com', role: 'patient' });

// An appointment tomorrow 10:00-10:30
const date = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const slot = db.prepare('INSERT INTO slots (doctor_id, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?)').run(doctor.id, date, '10:00', '10:30', 'booked');
const appt = Number(db.prepare('INSERT INTO appointments (slot_id, patient_id, doctor_id) VALUES (?, ?, ?)').run(Number(slot.lastInsertRowid), asha.id, doctor.id).lastInsertRowid);

const clock = (hhmm) => { app.locals.now = () => new Date(`${date}T${hhmm}:00`); };

describe('Story 2.1.3 - Video consultation link', () => {
  afterAll(() => { delete app.locals.now; });

  test('the patient gets a link during the appointment', async () => {
    clock('10:05');
    const res = await request(app).get(`/api/appointments/${appt}/video`).set(auth(asha));
    expect(res.statusCode).toBe(200);
    expect(res.body.link).toMatch(/^https:\/\/meet\.jit\.si\/CareCloud-/);
  });

  test('the doctor gets the same link', async () => {
    clock('10:05');
    const p = await request(app).get(`/api/appointments/${appt}/video`).set(auth(asha));
    const d = await request(app).get(`/api/appointments/${appt}/video`).set(auth(doctor));
    expect(d.statusCode).toBe(200);
    expect(d.body.link).toBe(p.body.link);
  });

  test('the room opens 10 minutes before the start', async () => {
    clock('09:55');
    const res = await request(app).get(`/api/appointments/${appt}/video`).set(auth(asha));
    expect(res.statusCode).toBe(200);
  });

  test('it is not open too early', async () => {
    clock('09:30');
    const res = await request(app).get(`/api/appointments/${appt}/video`).set(auth(asha));
    expect(res.statusCode).toBe(403);
    expect(res.body.opensAt).toBeDefined();
  });

  test('it is closed after the appointment ends', async () => {
    clock('10:45');
    const res = await request(app).get(`/api/appointments/${appt}/video`).set(auth(asha));
    expect(res.statusCode).toBe(403);
  });

  test('another patient cannot get the link', async () => {
    clock('10:05');
    const res = await request(app).get(`/api/appointments/${appt}/video`).set(auth(ravi));
    expect(res.statusCode).toBe(403);
    expect(res.body.link).toBeUndefined();
  });

  test('you must be logged in', async () => {
    const res = await request(app).get(`/api/appointments/${appt}/video`);
    expect(res.statusCode).toBe(401);
  });
});
