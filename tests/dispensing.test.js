process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');

const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
const asha = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
const medicare = makeUser({ name: 'Ravi Kumar', email: 'ravi@example.com', role: 'pharmacist', pharmacy: 'MediCare Pharmacy' });
const healthplus = makeUser({ name: 'Anita Sharma', email: 'anita@example.com', role: 'pharmacist', pharmacy: 'HealthPlus Pharmacy' });

describe('Story 4.1.2 - Pharmacist marks medicines as dispensed', () => {
  let id; // the prescription
  let items; // its two medicines

  const open = (user) => request(app).get(`/api/pharmacy/dispense/${id}`).set(auth(user));
  const dispense = (user, itemId) => request(app).post(`/api/pharmacy/dispense/${id}/items/${itemId}`).set(auth(user));

  beforeAll(async () => {
    const slot = db
      .prepare('INSERT INTO slots (doctor_id, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?)')
      .run(doctor.id, '2030-01-01', '10:00', '10:30', 'booked');
    const appointment = db
      .prepare('INSERT INTO appointments (slot_id, patient_id, doctor_id) VALUES (?, ?, ?)')
      .run(Number(slot.lastInsertRowid), asha.id, doctor.id);
    const res = await request(app)
      .post('/api/prescriptions')
      .set(auth(doctor))
      .send({
        appointmentId: Number(appointment.lastInsertRowid),
        pharmacyId: medicare.id,
        items: [
          { medicine: 'Paracetamol 500mg', dose: '1 tablet, 3 times a day', duration: '3 days' },
          { medicine: 'Cetirizine 10mg', dose: '1 tablet at night', duration: '5 days' },
        ],
      });
    id = res.body.id;
    items = db.prepare('SELECT id FROM prescription_items WHERE prescription_id = ? ORDER BY id').all(id);
  });

  test('a new prescription is pending and no medicine is dispensed', async () => {
    const res = await open(medicare);
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(res.body.items.map((i) => i.medicine)).toEqual(['Paracetamol 500mg', 'Cetirizine 10mg']);
    expect(res.body.items.map((i) => i.dispensed)).toEqual([false, false]);
  });

  test('another pharmacy, a patient and a doctor cannot dispense', async () => {
    expect((await dispense(healthplus, items[0].id)).statusCode).toBe(403);
    expect((await dispense(asha, items[0].id)).statusCode).toBe(403);
    expect((await dispense(doctor, items[0].id)).statusCode).toBe(403);
    expect((await open(medicare)).body.status).toBe('pending');
  });

  test('after one medicine the status is partly dispensed', async () => {
    const res = await dispense(medicare, items[0].id);
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('partly dispensed');
    expect(res.body.items.map((i) => i.dispensed)).toEqual([true, false]);
  });

  test('the same medicine cannot be dispensed twice', async () => {
    const res = await dispense(medicare, items[0].id);
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/already/i);
  });

  test('after the last medicine the status is dispensed, and it is locked', async () => {
    const res = await dispense(medicare, items[1].id);
    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('dispensed');

    const again = await dispense(medicare, items[1].id);
    expect(again.statusCode).toBe(409);
  });

  test('a medicine that is not in this prescription is rejected', async () => {
    const res = await dispense(medicare, 9999);
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toMatch(/medicine/i);
  });

  test('the patient sees the status', async () => {
    const res = await request(app).get('/api/prescriptions/mine').set(auth(asha));
    expect(res.body[0].dispenseStatus).toBe('dispensed');
  });
});
