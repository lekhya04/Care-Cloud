process.env.DB_PATH = ':memory:';
const express = require('express');
const request = require('supertest');
const app = require('../src/app');
const { makeUser, auth } = require('./helpers');
const { requireAuth } = require('../src/middleware/auth');

describe('Story 1.1.6 - One login, role screens', () => {
  const patient = makeUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'patient' });
  const doctor = makeUser({ name: 'Dr. Meera Rao', email: 'meera@example.com', role: 'doctor', speciality: 'General Physician' });

  test('valid login returns a token, the role and the dashboard page', async () => {
    const res = await request(app).post('/api/login').send({ email: 'asha@example.com', password: 'Strong@123' });
    expect(res.statusCode).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('patient');
    expect(res.body.redirect).toBe('/dashboard.html');
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('a wrong password is rejected', async () => {
    const res = await request(app).post('/api/login').send({ email: 'asha@example.com', password: 'Wrong@123' });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatch(/incorrect/i);
  });

  test('an unknown email gets the same message as a wrong password', async () => {
    const res = await request(app).post('/api/login').send({ email: 'nobody@example.com', password: 'Strong@123' });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatch(/incorrect/i);
  });

  test('empty fields are rejected', async () => {
    const res = await request(app).post('/api/login').send({});
    expect(res.statusCode).toBe(400);
  });

  test('/api/me needs a login', async () => {
    const res = await request(app).get('/api/me');
    expect(res.statusCode).toBe(401);
  });

  test('/api/me returns my role and my menu', async () => {
    const res = await request(app).get('/api/me').set('Authorization', `Bearer ${patient.token}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.user.role).toBe('patient');
    expect(res.body.menu).toBeDefined();
  });

  test("another role's page shows access denied", async () => {
    const mini = express();
    mini.get('/doctor-only', requireAuth('doctor'), (req, res) => res.json({ ok: true }));

    const asPatient = await request(mini).get('/doctor-only').set(auth(patient));
    expect(asPatient.statusCode).toBe(403);
    expect(asPatient.body.error).toMatch(/denied/i);

    const asDoctor = await request(mini).get('/doctor-only').set(auth(doctor));
    expect(asDoctor.statusCode).toBe(200);
  });

  test('a fake token is rejected', async () => {
    const res = await request(app).get('/api/me').set('Authorization', 'Bearer not.a.token');
    expect(res.statusCode).toBe(401);
  });
});
