process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');

const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
const other = makeUser({ name: 'Dr. Arjun Nair', email: 'arjun@example.com', role: 'doctor', speciality: 'Cardiologist' });
const asha = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
const ravi = makeUser({ name: 'Ravi Kumar', email: 'ravik@example.com', role: 'patient' });
const pharmacist = makeUser({ name: 'Anita Sharma', email: 'anita@example.com', role: 'pharmacist', pharmacy: 'MediCare Pharmacy' });

const slot = db.prepare('INSERT INTO slots (doctor_id, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?)').run(doctor.id, '2030-01-01', '10:00', '10:30', 'booked');
const appt = Number(db.prepare('INSERT INTO appointments (slot_id, patient_id, doctor_id) VALUES (?, ?, ?)').run(Number(slot.lastInsertRowid), asha.id, doctor.id).lastInsertRowid);

const body = { appointmentId: appt, pharmacyId: pharmacist.id, notes: 'Rest and drink water', items: [{ medicine: 'Paracetamol 500mg', dose: '1 tablet, 3 times a day', duration: '3 days' }] };

describe('Story 3.1.5 - Doctor writes an e-prescription', () => {
  test('the pharmacy list is available to the doctor', async () => {
    const res = await request(app).get('/api/pharmacies').set(auth(doctor));
    expect(res.statusCode).toBe(200);
    expect(res.body[0].name).toBe('MediCare Pharmacy');
  });

  test('the doctor sees the appointment is waiting for a prescription', async () => {
    const res = await request(app).get('/api/doctor/pending-prescriptions').set(auth(doctor));
    expect(res.body).toHaveLength(1);
    expect(res.body[0].patientName).toBe('Asha Rao');
  });

  test('the treating doctor can sign a prescription', async () => {
    const res = await request(app).post('/api/prescriptions').set(auth(doctor)).send(body);
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('signed');
    expect(res.body.items).toHaveLength(1);
    expect(res.body.pharmacyName).toBe('MediCare Pharmacy');
    expect(res.body.patientName).toBe('Asha Rao');
  });

  test('the patient can see their own prescription', async () => {
    const res = await request(app).get('/api/prescriptions/mine').set(auth(asha));
    expect(res.body).toHaveLength(1);
    expect(res.body[0].items[0].medicine).toBe('Paracetamol 500mg');
  });

  test('another patient sees nothing and cannot open it', async () => {
    const list = await request(app).get('/api/prescriptions/mine').set(auth(ravi));
    expect(list.body).toHaveLength(0);
    const one = await request(app).get('/api/prescriptions/1').set(auth(ravi));
    expect(one.statusCode).toBe(403);
  });

  test('the chosen pharmacist can open it', async () => {
    const res = await request(app).get('/api/prescriptions/1').set(auth(pharmacist));
    expect(res.statusCode).toBe(200);
  });

  test('a doctor cannot prescribe for someone else\'s appointment', async () => {
    const res = await request(app).post('/api/prescriptions').set(auth(other)).send(body);
    expect(res.statusCode).toBe(403);
  });

  test('a prescription needs at least one complete medicine', async () => {
    const none = await request(app).post('/api/prescriptions').set(auth(doctor)).send({ ...body, items: [] });
    expect(none.statusCode).toBe(400);
    const partial = await request(app).post('/api/prescriptions').set(auth(doctor)).send({ ...body, items: [{ medicine: 'Aspirin' }] });
    expect(partial.statusCode).toBe(400);
  });

  test('an unknown pharmacy is rejected', async () => {
    const res = await request(app).post('/api/prescriptions').set(auth(doctor)).send({ ...body, pharmacyId: 9999 });
    expect(res.statusCode).toBe(400);
  });

  test('patients cannot write prescriptions', async () => {
    const res = await request(app).post('/api/prescriptions').set(auth(asha)).send(body);
    expect(res.statusCode).toBe(403);
  });

  test('the appointment is marked completed', () => {
    const a = db.prepare('SELECT status FROM appointments WHERE id = ?').get(appt);
    expect(a.status).toBe('completed');
  });
});
