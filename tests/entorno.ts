// El entorno de las pruebas, que nunca llega a la base real:
// - Un Postgres temporal, creado al empezar y borrado al terminar, que solo
//   escucha en 127.0.0.1.
// - La web corre sobre una copia del código en una carpeta temporal, sin ningún
//   .env: .env.local apunta a la base compartida y Vite lo leería solo.
// - La base se arma con las migraciones del repositorio, desde cero.

import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import {
	appendFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";

const RAIZ = process.cwd();
const EXE = process.platform === "win32" ? ".exe" : "";
export const PLANTILLA = "plantilla";

// Lo que la web necesita. Se nombra uno por uno: así un .env no se copia nunca.
const COPIAR = [
	"src",
	"public",
	"package.json",
	"tsconfig.json",
	"vite.config.ts",
	"drizzle.config.ts",
	"sst-env.d.ts",
];

// Las variables de quien corre las pruebas, sin las que llevan a algo real.
function variables(extra: Record<string, string>) {
	const env = { ...process.env, ...extra };
	for (const k of Object.keys(env))
		if (/^(DATABASE_URL|CLOUDFLARE_|SST_|PG)/.test(k) && !(k in extra))
			delete env[k];
	return env;
}

// Los programas de Postgres: PG_BIN, el PATH o donde los dejan Homebrew y Debian.
function programa(nombre: string) {
	const versiones = (base: string, sub: string) =>
		existsSync(base)
			? readdirSync(base)
					.filter((d) => /^(postgresql(@\d+)?|\d+)$/.test(d))
					.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
					.map((d) => join(base, d, sub))
			: [];
	const lugares = [
		...(process.env.PG_BIN ? [process.env.PG_BIN] : []),
		...(process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":"),
		...versiones("/opt/homebrew/opt", "bin"),
		...versiones("/usr/local/opt", "bin"),
		...versiones("/usr/lib/postgresql", "bin"),
	];
	const donde = lugares
		.map((l) => join(l, nombre + EXE))
		.find((p) => existsSync(p));
	if (!donde)
		throw new Error(
			`No se encontró "${nombre}". Las pruebas necesitan PostgreSQL instalado (en Mac: brew install postgresql@18). Si está en otra carpeta, indícala en PG_BIN.`,
		);
	return donde;
}

export const puertoLibre = () =>
	new Promise<number>((si, no) => {
		const s = createServer();
		s.once("error", no);
		s.listen(0, "127.0.0.1", () => {
			const a = s.address();
			s.close(() => (a && typeof a === "object" ? si(a.port) : no()));
		});
	});

export const urlBase = (puerto: string, base: string) =>
	`postgresql://postgres@127.0.0.1:${puerto}/${base}`;

export async function enBase<T>(url: string, fn: (c: Client) => Promise<T>) {
	const { hostname } = new URL(url);
	if (hostname !== "127.0.0.1")
		throw new Error(`Las pruebas solo usan una base local, no ${hostname}.`);
	const c = new Client({ connectionString: url });
	await c.connect();
	try {
		return await fn(c);
	} finally {
		await c.end();
	}
}

// Antes de todas las pruebas; lo que devuelve corre al final.
export default async function preparar() {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), "efe-tests-")));
	const datos = join(dir, "pg");
	const pgCtl = programa("pg_ctl");
	const limpiar = () => {
		try {
			execFileSync(pgCtl, ["-D", datos, "-m", "immediate", "-w", "stop"], {
				stdio: "ignore",
			});
		} catch {
			// No llegó a arrancar.
		}
		rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
	};
	try {
		const web = join(dir, "web");
		mkdirSync(web);
		for (const f of COPIAR)
			cpSync(join(RAIZ, f), join(web, f), {
				recursive: true,
				filter: (de) => !/[\\/]\.env/.test(de),
			});
		// Varias webs a la vez se pelean por el depurador y el estado de Cloudflare,
		// que las pruebas no usan.
		const vite = join(web, "vite.config.ts");
		const original = readFileSync(vite, "utf8");
		const aislada = original.replace(
			"cloudflare({",
			"cloudflare({ inspectorPort: false, persistState: false,",
		);
		if (aislada === original)
			throw new Error("Cambió vite.config.ts: revisa tests/entorno.ts.");
		writeFileSync(vite, aislada);
		symlinkSync(
			join(RAIZ, "node_modules"),
			join(web, "node_modules"),
			"junction",
		);

		execFileSync(
			programa("initdb"),
			["-D", datos, "-U", "postgres", "-A", "trust", "-E", "UTF8", "-N"],
			{ stdio: "ignore", env: variables({ LC_ALL: "C" }) },
		);
		const puerto = String(await puertoLibre());
		appendFileSync(
			join(datos, "postgresql.conf"),
			`\nport = ${puerto}\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nfsync = off\n`,
		);
		execFileSync(
			pgCtl,
			["-D", datos, "-l", join(dir, "pg.log"), "-w", "start"],
			{ stdio: "ignore", env: variables({ LC_ALL: "C" }) },
		);
		await enBase(urlBase(puerto, "postgres"), (c) =>
			c.query(`create database ${PLANTILLA}`),
		);
		// Corre en la copia: drizzle.config.ts también lee .env.local.
		execFileSync(
			process.execPath,
			[join(RAIZ, "node_modules/drizzle-kit/bin.cjs"), "migrate"],
			{
				cwd: web,
				stdio: "pipe",
				env: variables({ DATABASE_URL: urlBase(puerto, PLANTILLA) }),
			},
		);
		process.env.EFE_TESTS_DIR = dir;
		process.env.EFE_TESTS_PUERTO = puerto;
	} catch (e) {
		limpiar();
		throw e;
	}
	return limpiar;
}

// La web de un proceso de pruebas, contra su propia base.
export async function levantarWeb(n: number, baseUrl: string) {
	const dir = process.env.EFE_TESTS_DIR;
	if (!dir) throw new Error("Falta el entorno: corre npm run pruebas.");
	const web = join(dir, "web");
	const puerto = await puertoLibre();
	const url = `http://127.0.0.1:${puerto}`;
	const wrangler = join(dir, `wrangler-${n}.json`);
	writeFileSync(
		wrangler,
		JSON.stringify({
			name: `tests-${n}`,
			main: "@tanstack/react-start/server-entry",
			compatibility_date: "2026-01-01",
			compatibility_flags: ["nodejs_compat"],
		}),
	);
	// Cada web con su caché: la de siempre está en node_modules, que es el real.
	// Por ser un enlace, Vite tiene que poder leer esa carpeta (las fuentes).
	const config = join(web, `vite.tests-${n}.ts`);
	writeFileSync(
		config,
		`import base from "./vite.config.ts";
export default async (env) => ({
	...(await base(env)),
	cacheDir: ${JSON.stringify(join(web, `.vite-${n}`))},
	server: { fs: { allow: ${JSON.stringify([web, join(RAIZ, "node_modules")])} } },
});
`,
	);
	const registro = join(dir, `web-${n}.log`);
	const p: ChildProcess = spawn(
		process.execPath,
		[
			join(RAIZ, "node_modules/vite/bin/vite.js"),
			"dev",
			"--config",
			config,
			"--host",
			"127.0.0.1",
			"--port",
			String(puerto),
			"--strictPort",
		],
		{
			cwd: web,
			env: variables({
				DATABASE_URL: baseUrl,
				SST_WRANGLER_PATH: wrangler,
				CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
				WRANGLER_SEND_METRICS: "false",
			}),
		},
	);
	const anotar = (d: Buffer) => appendFileSync(registro, d);
	p.stdout?.on("data", anotar);
	p.stderr?.on("data", anotar);
	const apagar = () =>
		new Promise<void>((fin) => {
			if (p.exitCode !== null) return fin();
			p.once("exit", () => fin());
			p.kill();
		});
	for (let i = 0; i < 120; i++) {
		if (p.exitCode !== null) break;
		try {
			const r = await fetch(`${url}/login`, {
				signal: AbortSignal.timeout(20_000),
			});
			if (r.ok) return { url, apagar };
		} catch {
			// Todavía no responde.
		}
		await new Promise((r) => setTimeout(r, 250));
	}
	await apagar();
	throw new Error(
		`La web de pruebas no arrancó:\n${existsSync(registro) ? readFileSync(registro, "utf8").slice(-3000) : "(sin registro)"}`,
	);
}
