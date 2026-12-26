process.env.DB_PATH = ':memory:';
const request = require('supertest');
const app = require('../src/app');

describe('Story 1.1.1 - Patient sign-up', () => {
  const patient = { name: 'Asha Rao', email: 'asha@example.com', password: 'Strong@123' };

  test('a new patient can sign up and gets the patient role', async () => {
    const res = await request(app).post('/api/signup').send(patient);
    expect(res.statusCode).toBe(201);
    expect(res.body.role).toBe('patient');
    expect(res.body.email).toBe(patient.email);
    expect(res.body.password).toBeUndefined();
  });

  test('a duplicate email is rejected with a clear message', async () => {
    const res = await request(app).post('/api/signup').send(patient);
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/already/i);
  });

  test('missing details are rejected', async () => {
    const res = await request(app).post('/api/signup').send({ email: 'x@example.com' });
    expect(res.statusCode).toBe(400);
  });

  test('a weak password is rejected', async () => {
    const res = await request(app)
      .post('/api/signup')
      .send({ name: 'Ravi', email: 'ravi@example.com', password: '123' });
    expect(res.statusCode).toBe(400);
  });
});
