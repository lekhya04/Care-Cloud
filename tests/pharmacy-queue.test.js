process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');
const { db, makeUser, auth } = require('./helpers');

const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });
const asha = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
const medicare = makeUser({ name: 'Ravi Kumar', email: 'ravi@example.com', role: 'pharmacist', pharmacy: 'MediCare Pharmacy' });
const healthplus = makeUser({ name: 'Anita Sharma', email: 'anita@example.com', role: 'pharmacist', pharmacy: 'HealthPlus Pharmacy' });

// The doctor signs a prescription for Asha and sends it to the given pharmacy.
async function signPrescription(startTime, pharmacy, medicine) {
  const slot = db
    .prepare('INSERT INTO slots (doctor_id, date, start_time, end_time, status) VALUES (?, ?, ?, ?, ?)')
    .run(doctor.id, '2030-01-01', startTime, '23:00', 'booked');
  const appointment = db
    .prepare('INSERT INTO appointments (slot_id, patient_id, doctor_id) VALUES (?, ?, ?)')
    .run(Number(slot.lastInsertRowid), asha.id, doctor.id);
  const res = await request(app)
    .post('/api/prescriptions')
    .set(auth(doctor))
    .send({
      appointmentId: Number(appointment.lastInsertRowid),
      pharmacyId: pharmacy.id,
      items: [{ medicine, dose: '1 tablet, 3 times a day', duration: '3 days' }],
    });
  return res.body.id;
}

describe('Story 4.1.1 - Pharmacist receives e-prescriptions in the queue', () => {
  let first;
  let second;

  beforeAll(async () => {
    first = await signPrescription('10:00', medicare, 'Paracetamol 500mg');
    second = await signPrescription('10:30', medicare, 'Cetirizine 10mg');
  });

  test('a signed prescription appears in the chosen pharmacy queue, oldest first', async () => {
    const res = await request(app).get('/api/pharmacy/queue').set(auth(medicare));
    expect(res.statusCode).toBe(200);
    expect(res.body.map((p) => p.id)).toEqual([first, second]);
    expect(res.body[0].patientName).toBe('Asha Rao');
    expect(res.body[0].doctorName).toBe('Dr. Meera Rao');
  });

  test('a prescription nobody has opened yet is marked as new', async () => {
    const res = await request(app).get('/api/pharmacy/queue').set(auth(medicare));
    expect(res.body[0].isNew).toBe(true);
    expect(res.body[1].isNew).toBe(true);
  });

  test('the pharmacist can open the full details', async () => {
    const res = await request(app).get(`/api/pharmacy/queue/${first}`).set(auth(medicare));
    expect(res.statusCode).toBe(200);
    expect(res.body.patientName).toBe('Asha Rao');
    expect(res.body.items).toEqual([
      { medicine: 'Paracetamol 500mg', dose: '1 tablet, 3 times a day', duration: '3 days' },
    ]);
  });

  test('the new label goes away only for the prescription that was opened', async () => {
    const res = await request(app).get('/api/pharmacy/queue').set(auth(medicare));
    expect(res.body.find((p) => p.id === first).isNew).toBe(false);
    expect(res.body.find((p) => p.id === second).isNew).toBe(true);
  });

  test('another pharmacy cannot see it', async () => {
    const list = await request(app).get('/api/pharmacy/queue').set(auth(healthplus));
    expect(list.statusCode).toBe(200);
    expect(list.body).toHaveLength(0);

    const one = await request(app).get(`/api/pharmacy/queue/${first}`).set(auth(healthplus));
    expect(one.statusCode).toBe(403);
  });

  test('only pharmacists can open the queue, and they must be logged in', async () => {
    const asPatient = await request(app).get('/api/pharmacy/queue').set(auth(asha));
    expect(asPatient.statusCode).toBe(403);
    const asDoctor = await request(app).get('/api/pharmacy/queue').set(auth(doctor));
    expect(asDoctor.statusCode).toBe(403);
    const anonymous = await request(app).get('/api/pharmacy/queue');
    expect(anonymous.statusCode).toBe(401);
  });
});
