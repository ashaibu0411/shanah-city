process.env.THEME_QA_FULL = "1";
const { spawn } = require("node:child_process");

const child = spawn("npx", ["playwright", "test", "-c", "playwright.theme-qa.config.ts"], {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 1));
