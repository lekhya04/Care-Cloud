const { test, expect } = require('@playwright/test');
const { login, sendPrescription } = require('./helpers');

const PATIENT = 'Divya Dispense';
const EMAIL = 'divya.dispense@example.com';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  await sendPrescription(request, {
    patient: PATIENT,
    email: EMAIL,
    pharmacy: 'HealthPlus Pharmacy',
    medicines: ['Paracetamol 500mg', 'Cetirizine 10mg'],
  });
});

async function openPrescription(page) {
  await login(page, 'anita@carecloud.test');
  await page.goto('/pharmacy.html');
  await page.locator('#queue tr', { hasText: PATIENT }).locator('button:has-text("Open")').click();
  await expect(page.locator('#details')).toContainText(PATIENT);
}

const medicineRow = (page, name) => page.locator('#details tr', { hasText: name });

test('4.1.2 after one medicine the prescription is partly dispensed', async ({ page }) => {
  await openPrescription(page);
  await expect(page.locator('#status')).toHaveText('pending');
  await medicineRow(page, 'Paracetamol').locator('button').click();
  await expect(page.locator('#status')).toHaveText('partly dispensed');
  await expect(medicineRow(page, 'Paracetamol')).toContainText('Given');
});

test('4.1.2 a medicine that was given cannot be dispensed again', async ({ page }) => {
  await openPrescription(page);
  await expect(medicineRow(page, 'Paracetamol')).toContainText('Given');
  await expect(medicineRow(page, 'Paracetamol').locator('button')).toHaveCount(0);
  await expect(medicineRow(page, 'Cetirizine').locator('button')).toHaveCount(1);
});

test('4.1.2 after the last medicine it is dispensed and locked', async ({ page }) => {
  await openPrescription(page);
  await medicineRow(page, 'Cetirizine').locator('button').click();
  await expect(page.locator('#status')).toHaveText('dispensed');
  await expect(page.locator('#details button')).toHaveCount(0);
});

test('4.1.2 the patient sees that everything was dispensed', async ({ page }) => {
  await login(page, EMAIL);
  await page.click('text=My prescriptions');
  await expect(page.locator('#list .badge')).toHaveText('dispensed');
});
