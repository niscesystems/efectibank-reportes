// Corre un script de base de datos (db:estado, db:migrate, db:importar,
// db:usuario, db:contrasena, db:root) contra
// la base de un stage de SST, tomando la conexión del secreto DatabaseUrl de ese
// stage. La cadena no se escribe en ningún archivo ni se muestra: solo pasa como
// DATABASE_URL al comando (dotenv no pisa una variable que ya existe).
//
// Uso: npm run db:stage -- <stage> <script> [-- argumentos]
//   npm run db:stage -- production db:estado
//   npm run db:stage -- production db:migrate
//   npm run db:stage -- production db:importar -- "balas.xlsx" --revisar
//   npm run db:stage -- production db:root
//   npm run db:stage -- production db:usuario -- nestor.castillo Néstor Castillo admin
//   npm run db:stage -- production db:contrasena -- admin

import { execFileSync, spawnSync } from "node:child_process";

const [stage, script, ...resto] = process.argv.slice(2);
const permitidos = [
	"db:estado",
	"db:migrate",
	"db:importar",
	"db:usuario",
	"db:contrasena",
	"db:root",
];
if (!stage || !script || !permitidos.includes(script)) {
	console.error(
		`Uso: npm run db:stage -- <stage> <${permitidos.join("|")}> [-- argumentos]`,
	);
	process.exit(1);
}

// npm y npx se corren con el mismo npm que lanzó este script (npm_execpath):
// en Windows son archivos .cmd que execFile no encuentra sin una consola, y con
// consola los argumentos con espacios se romperían.
function npm(args: string[]): [string, string[]] {
	const cli = process.env.npm_execpath;
	if (cli) return [process.execPath, [cli, ...args]];
	return ["npm", args];
}

let url = "";
try {
	const [cmd, args] = npm([
		"exec",
		"--",
		"sst",
		"secret",
		"list",
		"--stage",
		stage,
	]);
	const salida = execFileSync(cmd, args, {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	url = /^DatabaseUrl=(.+)$/m.exec(salida)?.[1]?.trim() ?? "";
} catch (e) {
	// Si no se pudo ni preguntar, se dice por qué (no es que falte el secreto).
	// El motivo lo da SST por stderr (los secretos salen por stdout, que no se
	// muestra); por si acaso, una URL de conexión no se imprime.
	const motivo = String((e as { stderr?: unknown }).stderr ?? "")
		.replace(/postgres(ql)?:\/\/\S+/gi, "postgresql://…")
		.trim();
	console.error(
		`No se pudieron leer los secretos de SST: ${e instanceof Error ? e.message.split("\n")[0] : e}${motivo ? `\n${motivo}` : ""}`,
	);
	process.exit(1);
}
if (!url) {
	console.error(
		`El stage "${stage}" no tiene el secreto DatabaseUrl. Defínelo con:\n  npx sst secret set DatabaseUrl "postgresql://…" --stage ${stage}`,
	);
	process.exit(1);
}

const u = new URL(url);
console.log(
	`Stage ${stage}: base "${u.pathname.slice(1)}" en …${u.hostname.split(".").slice(1).join(".")}${u.hostname.includes("-pooler") ? " (con -pooler: para Hyperdrive conviene la conexión directa)" : ""}\n`,
);

const [cmd, args] = npm(["run", script, ...resto]);
const r = spawnSync(cmd, args, {
	stdio: "inherit",
	env: { ...process.env, DATABASE_URL: url },
});
process.exit(r.status ?? 1);
