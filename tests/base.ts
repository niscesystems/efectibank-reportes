// Lo que usan todas las pruebas: `import { expect, test } from "./base"`. Cada
// proceso levanta una web con su propia base y cada prueba empieza con los datos
// de datos.ts recién sembrados.

import {
	type Browser,
	type BrowserContext,
	test as basico,
	expect,
	type Locator,
	type Page,
} from "@playwright/test";
import type { Client } from "pg";
import { hashToken, nuevoToken } from "#/lib/contrasena";
import { type Persona, sembrar } from "./datos";
import { enBase, levantarWeb, PLANTILLA, urlBase } from "./entorno";

export { expect };

type Web = { url: string; db: string };
type Llamada = {
	url: string;
	metodo: string;
	cabeceras: Record<string, string>;
	cuerpo: string | null;
};
// Una página con sesión y lo que le ha pedido al servidor.
export type Sesion = {
	page: Page;
	ir: (ruta: string) => Promise<void>;
	llamadas: Llamada[];
	// La última escritura cuyo cuerpo contiene ese texto.
	escritura: (texto: string) => Llamada;
	// Repite una llamada con la sesión de esta persona, saltándose la pantalla;
	// `cambia` altera lo que se envía. Devuelve "<estado> <respuesta>".
	enviar: (l: Llamada, cambia?: (cuerpo: string) => string) => Promise<string>;
};
type Opciones = { ancho?: number; alto?: number };

async function abrirSesion(
	browser: Browser,
	web: Web,
	usuario: Persona,
	{ ancho = 1500, alto = 950 }: Opciones = {},
): Promise<{ sesion: Sesion; contexto: BrowserContext; errores: string[] }> {
	const token = nuevoToken();
	const hash = await hashToken(token);
	await enBase(web.db, (c) =>
		c.query(
			"insert into sesiones(usuario_id,token_hash,expira_en) select id,$2,now()+interval '1 hour' from usuarios where usuario=$1",
			[usuario, hash],
		),
	);
	const contexto = await browser.newContext({
		baseURL: web.url,
		viewport: { width: ancho, height: alto },
	});
	await contexto.addCookies([
		{
			name: "bp_sesion",
			value: encodeURIComponent(token),
			url: web.url,
			httpOnly: true,
		},
	]);
	const page = await contexto.newPage();
	const errores: string[] = [];
	const llamadas: Llamada[] = [];
	page.on("pageerror", (e) => errores.push(`${usuario}: ${e.message}`));
	page.on("request", (r) => {
		if (/_serverFn/.test(r.url()))
			llamadas.push({
				url: r.url(),
				metodo: r.method(),
				cabeceras: r.headers(),
				cuerpo: r.postData(),
			});
	});
	const sesion: Sesion = {
		page,
		llamadas,
		ir: async (ruta) => {
			await page.goto(ruta, { waitUntil: "networkidle" });
		},
		escritura: (texto) => {
			const l = llamadas
				.filter((x) => x.metodo === "POST" && x.cuerpo?.includes(texto))
				.at(-1);
			if (!l) throw new Error(`No se envió nada con "${texto}".`);
			return l;
		},
		enviar: (l, cambia = (c) => c) => {
			const cuerpo = l.cuerpo === null ? null : cambia(l.cuerpo);
			return page.evaluate(
				async ({ url, metodo, cabeceras, cuerpo }) => {
					const r = await fetch(url, {
						method: metodo,
						body: cuerpo,
						headers: Object.fromEntries(
							Object.entries(cabeceras).filter(([k]) =>
								/^(accept$|x-|content-type$)/.test(k),
							),
						),
					});
					return `${r.status} ${await r.text()}`;
				},
				{ ...l, cuerpo },
			);
		},
	};
	return { sesion, contexto, errores };
}

export const test = basico.extend<
	{
		// Una consulta directa a la base de la prueba.
		enDb: <T>(fn: (c: Client) => Promise<T>) => Promise<T>;
		entrar: (usuario: Persona, opciones?: Opciones) => Promise<Sesion>;
	},
	{ web: Web }
>({
	web: [
		async ({ browser }, usar, info) => {
			const puerto = process.env.EFE_TESTS_PUERTO ?? "";
			const nombre = `prueba_${info.workerIndex}`;
			await enBase(urlBase(puerto, "postgres"), (c) =>
				c.query(`create database ${nombre} template ${PLANTILLA}`),
			);
			const db = urlBase(puerto, nombre);
			const { url, apagar } = await levantarWeb(info.workerIndex, db);
			try {
				// La primera visita prepara el código de cada pestaña y puede recargar
				// la página; se hace aquí para que no le toque a una prueba.
				await enBase(db, sembrar);
				const { sesion, contexto } = await abrirSesion(
					browser,
					{ url, db },
					"jefa.prueba",
				);
				for (const r of [
					"/",
					"/resumen",
					"/constructor",
					"/tareas",
					"/glosario",
					"/perfil",
					"/usuarios",
					"/",
				])
					await sesion.ir(r);
				await contexto.close();
				await usar({ url, db });
			} finally {
				await apagar();
			}
		},
		{ scope: "worker", timeout: 120_000 },
	],
	baseURL: async ({ web }, usar) => usar(web.url),
	enDb: [
		async ({ web }, usar) => {
			await enBase(web.db, sembrar);
			await usar((fn) => enBase(web.db, fn));
		},
		{ auto: true },
	],
	entrar: async ({ web, browser }, usar) => {
		const abiertas: Awaited<ReturnType<typeof abrirSesion>>[] = [];
		await usar(async (usuario, opciones) => {
			const a = await abrirSesion(browser, web, usuario, opciones);
			abiertas.push(a);
			return a.sesion;
		});
		for (const a of abiertas) await a.contexto.close();
		// Un error de JavaScript en la página hace fallar la prueba.
		expect(abiertas.flatMap((a) => a.errores)).toEqual([]);
	},
});

// --- Atajos de la pantalla -----------------------------------------------------

export const dialogo = (p: Page) => p.locator("dialog.cu-dlg");
export const accion = (p: Page, que: string, quien: string) =>
	p.getByRole("button", { name: `${que}: ${quien}`, exact: true });
export const casilla = (p: Page, grupo: string, permiso: string) =>
	p
		.getByRole("group", { name: grupo, exact: true })
		.getByRole("checkbox", { name: permiso });
export const guardado = (p: Page) =>
	p.locator(".ur-aviso", { hasText: /^Guardado$/ }).waitFor();
export const pestanas = async (p: Page) =>
	(await p.locator("#pestanas a").allInnerTexts()).map((t) => t.trim());
export async function confirmar(p: Page, boton: string) {
	await dialogo(p).getByRole("button", { name: boton, exact: true }).click();
	await dialogo(p).waitFor({ state: "detached" });
}
export const ninguno = async (...l: Locator[]) => {
	for (const x of l) await expect(x).toHaveCount(0);
};
