const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "tests",
  testMatch: /.*\.spec\.js/,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4000",
    viewport: { width: 448, height: 364 },
    hasTouch: true,
  },
  webServer: {
    command: "python3 -m http.server 4000 --directory _site",
    url: "http://127.0.0.1:4000/cook/",
    reuseExistingServer: true,
  },
});
