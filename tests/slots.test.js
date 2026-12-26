process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');
const { isoDate } = require('../src/time');

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

describe('Story 3.1.1 - Doctor sets working days and time slots', () => {
  const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
  const patient = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
  const day = tomorrow();
  const plan = { days: [day.getDay()], startTime: '09:00', endTime: '11:00', slotMinutes: 30, breakStart: '10:00', breakEnd: '10:30', daysAhead: 1, fromDate: isoDate(day) };

  test('a doctor can publish slots, and breaks are left out', async () => {
    const res = await request(app).post('/api/doctor/slots').set(auth(doctor)).send(plan);
    expect(res.statusCode).toBe(201);
    expect(res.body.created).toBe(3); // 09:00, 09:30 and 10:30 (10:00 is the break)

    const list = await request(app).get('/api/doctor/slots').set(auth(doctor));
    expect(list.body).toHaveLength(3);
    expect(list.body.map((s) => s.startTime)).toEqual(['09:00', '09:30', '10:30']);
    expect(list.body[0].status).toBe('free');
  });

  test('publishing the same plan again does not create duplicates', async () => {
    const res = await request(app).post('/api/doctor/slots').set(auth(doctor)).send(plan);
    expect(res.statusCode).toBe(201);
    expect(res.body.created).toBe(0);
    expect(res.body.skipped).toBe(3);
  });

  test('no slots are created outside the chosen working days', async () => {
    const otherDay = (day.getDay() + 1) % 7;
    const res = await request(app)
      .post('/api/doctor/slots')
      .set(auth(doctor))
      .send({ ...plan, days: [otherDay] });
    expect(res.statusCode).toBe(201);
    expect(res.body.created).toBe(0);
  });

  test('an end time before the start time is rejected', async () => {
    const res = await request(app)
      .post('/api/doctor/slots')
      .set(auth(doctor))
      .send({ ...plan, startTime: '12:00', endTime: '09:00' });
    expect(res.statusCode).toBe(400);
  });

  test('choosing no working day is rejected', async () => {
    const res = await request(app).post('/api/doctor/slots').set(auth(doctor)).send({ ...plan, days: [] });
    expect(res.statusCode).toBe(400);
  });

  test('a doctor can remove a free slot but not a booked one or another doctor\'s', async () => {
    const other = makeUser({ name: 'Dr. Arjun Nair', email: 'arjun@example.com', role: 'doctor' });
    const list = await request(app).get('/api/doctor/slots').set(auth(doctor));
    const [first, second] = list.body;

    const notMine = await request(app).delete(`/api/doctor/slots/${first.id}`).set(auth(other));
    expect(notMine.statusCode).toBe(409);

    db.prepare("UPDATE slots SET status = 'booked' WHERE id = ?").run(second.id);
    const booked = await request(app).delete(`/api/doctor/slots/${second.id}`).set(auth(doctor));
    expect(booked.statusCode).toBe(409);

    const ok = await request(app).delete(`/api/doctor/slots/${first.id}`).set(auth(doctor));
    expect(ok.statusCode).toBe(200);
    const after = await request(app).get('/api/doctor/slots').set(auth(doctor));
    expect(after.body).toHaveLength(2);
  });

  test('a patient cannot set slots', async () => {
    const res = await request(app).post('/api/doctor/slots').set(auth(patient)).send(plan);
    expect(res.statusCode).toBe(403);
  });

  test('you must be logged in', async () => {
    const res = await request(app).post('/api/doctor/slots').send(plan);
    expect(res.statusCode).toBe(401);
  });
});
