import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".", timeout: 30000, retries: 1, workers: 2, reporter: "list",
  use: { baseURL: "http://127.0.0.1:8123", locale: "fr-FR", timezoneId: "Europe/Paris", reducedMotion: "reduce", launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {} },
  projects: [
    { name: "telephone", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "ordinateur", use: { viewport: { width: 1280, height: 850 } } },
  ],
  webServer: { command: "python3 -m http.server 8123 --bind 127.0.0.1 --directory ..", url: "http://127.0.0.1:8123/index.html", reuseExistingServer: true },
});
