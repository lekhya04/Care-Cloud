const { test, expect } = require('@playwright/test');
const { login, sendPrescription } = require('./helpers');

const PATIENT = 'Kiran Queue';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request }) => {
  await sendPrescription(request, {
    patient: PATIENT,
    email: 'kiran.queue@example.com',
    pharmacy: 'MediCare Pharmacy',
    medicines: ['Amoxicillin 250mg'],
  });
});

test('4.1.1 a signed prescription reaches the chosen pharmacy with a new label', async ({ page }) => {
  await login(page, 'ravi@carecloud.test');
  await page.click('text=Prescription queue');
  const row = page.locator('#queue tr', { hasText: PATIENT });
  await expect(row).toContainText('Dr. Arjun Nair');
  await expect(row.locator('.badge')).toHaveText('new');
});

test('4.1.1 opening it shows the medicines and removes the new label', async ({ page }) => {
  await login(page, 'ravi@carecloud.test');
  await page.goto('/pharmacy.html');
  const row = page.locator('#queue tr', { hasText: PATIENT });
  await row.locator('button:has-text("Open")').click();
  await expect(page.locator('#details')).toContainText(`Prescription for ${PATIENT}`);
  await expect(page.locator('#details')).toContainText('Amoxicillin 250mg');
  await expect(row.locator('.badge')).toHaveText('pending');
});

test('4.1.1 another pharmacy cannot see it', async ({ page }) => {
  await login(page, 'anita@carecloud.test');
  await page.goto('/pharmacy.html');
  await expect(page.locator('#queue')).not.toContainText('Loading');
  await expect(page.locator('#queue')).not.toContainText(PATIENT);
});

test('4.1.1 a patient cannot open the pharmacy page', async ({ page }) => {
  await login(page, 'asha@carecloud.test');
  await page.goto('/pharmacy.html');
  await expect(page.locator('h1')).toHaveText('Access denied');
});
