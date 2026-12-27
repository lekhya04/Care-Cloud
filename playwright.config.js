const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  testMatch: '*.e2e.js',
  workers: 1, // one after another, because the stories build on each other
  timeout: 30000,
  outputDir: './e2e/results',
  reporter: [['list'], ['html', { outputFolder: './e2e/report', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3100',
    channel: 'chrome', // uses the Google Chrome already on your laptop
    screenshot: 'on',
    launchOptions: { slowMo: Number(process.env.SLOWMO || 0) },
  },
  // Starts Care Cloud on its own port with its own database, so your real data is not touched.
  webServer: {
    command: 'node e2e/start-server.js',
    url: 'http://localhost:3100/login.html',
    reuseExistingServer: false,
  },
});
