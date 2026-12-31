// Shared steps for the browser tests.
const { expect } = require('@playwright/test');

const PASSWORD = 'Care@1234';

// Log in through the real login page.
async function login(page, email, password = PASSWORD) {
  await page.goto('/login.html');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button:has-text("Log in")');
  await expect(page.locator('#hello')).toBeVisible();
}

async function call(request, method, path, token, data) {
  const res = await request[method](`/api${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data,
  });
  expect(res.ok(), `${method} ${path} answered ${res.status()}`).toBeTruthy();
  return res.json();
}

const tokenOf = async (request, email, password = PASSWORD) =>
  (await call(request, 'post', '/login', null, { email, password })).token;

// Quickly prepares a signed prescription: a new patient books Dr. Arjun Nair,
// and he sends the medicines to the chosen pharmacy.
async function sendPrescription(request, { patient, email, pharmacy, medicines }) {
  await call(request, 'post', '/signup', null, { name: patient, email, password: PASSWORD });
  const patientToken = await tokenOf(request, email);
  const doctorToken = await tokenOf(request, 'arjun@carecloud.test');

  await call(request, 'post', '/doctor/slots', doctorToken, {
    days: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '12:00', daysAhead: 3,
  });
  const free = (await call(request, 'get', '/doctor/slots', doctorToken)).filter((s) => s.status === 'free');
  const slot = free[free.length - 1];
  const appointment = await call(request, 'post', '/appointments', patientToken, { slotId: slot.id });

  const chosen = (await call(request, 'get', '/pharmacies', doctorToken)).find((p) => p.name === pharmacy);
  await call(request, 'post', '/prescriptions', doctorToken, {
    appointmentId: appointment.id,
    pharmacyId: chosen.id,
    items: medicines.map((medicine) => ({ medicine, dose: '1 tablet, twice a day', duration: '5 days' })),
  });
}

module.exports = { login, sendPrescription };
