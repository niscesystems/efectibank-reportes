import { defineConfig } from "@playwright/test";

// Pruebas de permisos, roles, usuarios y vista previa (npm run pruebas). Qué cubre
// cada archivo: "Pruebas" en CLAUDE.md. Usan el Google Chrome instalado.
export default defineConfig({
	testDir: "tests",
	globalSetup: "./tests/entorno.ts",
	// Cada proceso tiene su propia base y su propia web (tests/base.ts).
	fullyParallel: true,
	workers: 3,
	timeout: 30_000,
	expect: { timeout: 8_000 },
	reporter: [["list"]],
	use: {
		channel: "chrome",
		viewport: { width: 1500, height: 950 },
		actionTimeout: 8_000,
		navigationTimeout: 20_000,
		screenshot: "only-on-failure",
	},
});
