const { test, expect } = require('@playwright/test');

const PASSWORD = 'Care@1234';

async function login(page, email, password = PASSWORD) {
  await page.goto('/login.html');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button:has-text("Log in")');
}

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

test.describe.configure({ mode: 'serial' });

test('1.1.1 a new patient can sign up and log in', async ({ page }) => {
  await page.goto('/signup.html');
  await page.fill('#name', 'Ravi Test');
  await page.fill('#email', 'ravi.test@example.com');
  await page.fill('#password', 'Strong123');
  await page.click('button:has-text("Sign up")');
  await expect(page.locator('#msg')).toContainText('Account created');
  await page.waitForURL('**/login.html');

  await login(page, 'ravi.test@example.com', 'Strong123');
  await expect(page.locator('#hello')).toHaveText('Welcome, Ravi Test');
});

test('1.1.1 a weak password is rejected', async ({ page }) => {
  await page.goto('/signup.html');
  await page.fill('#name', 'Weak Test');
  await page.fill('#email', 'weak@example.com');
  await page.fill('#password', '123');
  await page.click('button:has-text("Sign up")');
  await expect(page.locator('#msg')).toContainText('at least 8 characters');
});

test('1.1.6 a wrong password is rejected', async ({ page }) => {
  await login(page, 'asha@carecloud.test', 'Wrong1234');
  await expect(page.locator('#msg')).toContainText('Incorrect email or password');
});

test('1.1.6 a patient cannot open the doctor page', async ({ page }) => {
  await login(page, 'asha@carecloud.test');
  await expect(page.locator('#menu')).toContainText('Book appointment');
  await expect(page.locator('#menu')).not.toContainText('Set my slots');
  await page.goto('/slots.html');
  await expect(page.locator('h1')).toHaveText('Access denied');
});

test('3.1.1 a doctor can publish slots', async ({ page }) => {
  await login(page, 'meera@carecloud.test');
  await page.click('text=Set my slots');
  await expect(page.locator('#list')).toContainText('No slots yet');
  for (const day of await page.locator('#days input').all()) await day.check();
  await page.click('#publish');
  await expect(page.locator('#msg')).toContainText('new slots published');
  await expect(page.locator('#list table')).toContainText('free');
});

test('2.1.1 a patient can book, and the slot disappears', async ({ page }) => {
  await login(page, 'asha@carecloud.test');
  await page.click('text=Book appointment');
  await page.selectOption('#spec', 'General Physician');
  await page.fill('#date', tomorrow());
  await page.click('#find');

  const nine = page.locator('.slotbtn', { hasText: '09:00' });
  await nine.click();
  await expect(page.locator('#msg')).toContainText('Booked with Dr. Meera Rao');
  await expect(nine).toHaveCount(0);
  await expect(page.locator('#mine')).toContainText('09:00');
});

test('2.1.3 the video room is closed before the appointment time', async ({ page }) => {
  await login(page, 'asha@carecloud.test');
  await page.click('text=Video consultation');
  await page.click('button:has-text("Join")');
  await expect(page.locator('#msg')).toContainText('not open yet');
});

test('3.1.5 the doctor signs a prescription and the patient sees it', async ({ page }) => {
  await login(page, 'meera@carecloud.test');
  await page.click('text=Write prescription');
  await expect(page.locator('#appt')).toContainText('Asha Rao');
  await page.fill('.m', 'Paracetamol 500mg');
  await page.fill('.d', '1 tablet, 3 times a day');
  await page.fill('.u', '3 days');
  await page.click('#sign');
  await expect(page.locator('#msg')).toContainText('Prescription signed');

  await page.click('#logout');
  await page.waitForURL('**/login.html');
  await login(page, 'asha@carecloud.test');
  await page.click('text=My prescriptions');
  await expect(page.locator('#list')).toContainText('Paracetamol 500mg');
});
