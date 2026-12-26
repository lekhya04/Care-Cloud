process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');
const { isoDate } = require('../src/time');

function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
}

describe('Story 2.1.1 - Patient books an appointment', () => {
  const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
  const heart = makeUser({ name: 'Dr. Arjun Nair', email: 'arjun@example.com', role: 'doctor', speciality: 'Cardiologist' });
  const asha = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
  const ravi = makeUser({ name: 'Ravi Kumar', email: 'ravik@example.com', role: 'patient' });
  const date = isoDate(daysFromNow(2));
  let slotId;

  beforeAll(async () => {
    const day = daysFromNow(2);
    await request(app)
      .post('/api/doctor/slots')
      .set(auth(doctor))
      .send({ days: [day.getDay()], startTime: '09:00', endTime: '10:00', slotMinutes: 30, daysAhead: 1, fromDate: date });
    slotId = db.prepare('SELECT id FROM slots WHERE doctor_id = ? ORDER BY start_time').get(doctor.id).id;
  });

  test('a patient can see the doctors and filter by speciality', async () => {
    const all = await request(app).get('/api/doctors').set(auth(asha));
    expect(all.statusCode).toBe(200);
    expect(all.body).toHaveLength(2);

    const one = await request(app).get('/api/doctors?speciality=Cardiologist').set(auth(asha));
    expect(one.body).toHaveLength(1);
    expect(one.body[0].name).toBe('Dr. Arjun Nair');
  });

  test('free slots are listed for a doctor and date', async () => {
    const res = await request(app).get(`/api/doctors/${doctor.id}/slots?date=${date}`).set(auth(asha));
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  test('a patient can book a slot and it appears in my appointments', async () => {
    const res = await request(app).post('/api/appointments').set(auth(asha)).send({ slotId });
    expect(res.statusCode).toBe(201);
    expect(res.body.doctorName).toBe('Dr. Meera Rao');
    expect(res.body.status).toBe('booked');

    const mine = await request(app).get('/api/appointments/mine').set(auth(asha));
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].date).toBe(date);
  });

  test('a booked slot disappears from the free list', async () => {
    const res = await request(app).get(`/api/doctors/${doctor.id}/slots?date=${date}`).set(auth(asha));
    expect(res.body).toHaveLength(1);
  });

  test('two patients cannot book the same slot', async () => {
    const res = await request(app).post('/api/appointments').set(auth(ravi)).send({ slotId });
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/booked/i);
  });

  test('the doctor sees who booked', async () => {
    const res = await request(app).get('/api/doctor/appointments').set(auth(doctor));
    expect(res.body).toHaveLength(1);
    expect(res.body[0].patientName).toBe('Asha Rao');
  });

  test('a slot in the past cannot be booked', async () => {
    const info = db
      .prepare('INSERT INTO slots (doctor_id, date, start_time, end_time) VALUES (?, ?, ?, ?)')
      .run(doctor.id, isoDate(daysFromNow(-1)), '09:00', '09:30');
    const res = await request(app).post('/api/appointments').set(auth(ravi)).send({ slotId: Number(info.lastInsertRowid) });
    expect(res.statusCode).toBe(400);
  });

  test('a missing or unknown slot is rejected', async () => {
    const none = await request(app).post('/api/appointments').set(auth(ravi)).send({});
    expect(none.statusCode).toBe(400);
    const unknown = await request(app).post('/api/appointments').set(auth(ravi)).send({ slotId: 9999 });
    expect(unknown.statusCode).toBe(404);
  });

  test('only patients can book, and they must be logged in', async () => {
    const asDoctor = await request(app).post('/api/appointments').set(auth(doctor)).send({ slotId });
    expect(asDoctor.statusCode).toBe(403);
    const anonymous = await request(app).post('/api/appointments').send({ slotId });
    expect(anonymous.statusCode).toBe(401);
  });
});
