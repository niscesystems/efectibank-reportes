// Qué ve cada quien en cada pestaña según sus permisos, y qué se niega a dar el
// servidor aunque se le pida directo.

import type { Page } from "@playwright/test";
import { Permiso } from "#/lib/constants";
import { expect, ninguno, type Sesion, test } from "./base";
import { personalizar } from "./datos";

const enUrl = (o: unknown) => encodeURIComponent(JSON.stringify(o));
const controles = (p: Page) => ({
	buscar: p.locator("search.rp-buscar"),
	panel: p.locator("#filtros-toggle"),
	columnas: p.locator("#cols-open"),
	excel: p.locator("#descargar"),
});
const main = (p: Page) => p.locator("main");
const fichas = (p: Page) => p.locator("a.fx-enlace");

async function bajarExcel(s: Sesion) {
	s.llamadas.length = 0;
	const [d] = await Promise.all([
		s.page.waitForEvent("download"),
		controles(s.page).excel.click(),
	]);
	await d.path();
	const l = s.llamadas.at(-1);
	if (!l) throw new Error("El Excel no pidió filas al servidor.");
	return l;
}

test("un lector con todo ve todos los controles", async ({ entrar }) => {
	const { page, ir } = await entrar("beto.lector");
	await ir("/");
	for (const c of Object.values(controles(page)))
		await expect(c).toHaveCount(1);
	await expect(main(page)).toContainText("Este año");
	await expect(main(page)).toContainText("Priorizado");
	await fichas(page).first().click();
	await expect(page.locator("dialog.fx .fx-reg").first()).toBeVisible();
	await ir("/constructor");
	await expect(page.getByText("+ Crear reporte")).toHaveCount(1);
});

test("Solicitudes sin sus funciones", async ({ entrar, enDb }) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", {
			quita: [
				Permiso.SOLICITUDES_BUSCADOR,
				Permiso.SOLICITUDES_PERIODO,
				Permiso.SOLICITUDES_ESTADOS,
				Permiso.SOLICITUDES_FILTROS,
				Permiso.SOLICITUDES_COLUMNAS,
				Permiso.SOLICITUDES_EXCEL,
			],
		}),
	);
	const { page, ir } = await entrar("ana.lectora");
	await ir("/");
	await expect(fichas(page)).toHaveCount(2);
	await ninguno(...Object.values(controles(page)));
	await expect(main(page)).not.toContainText("Este año");
	await expect(main(page)).not.toContainText("Pruebas QA");
	const columnas = await page.locator("th.ord").count();
	// La URL no se salta lo que no tiene.
	await ir(
		`/?q=uno&colf=${enUrl({ estado: ["Desarrollo"] })}&per=${enUrl({ c: "fecha_produccion", a: "2020-01-01", b: "2020-12-31" })}&cols=${enUrl(["comentario", "id_solicitud"])}`,
	);
	await expect(fichas(page)).toHaveCount(2);
	await expect(page.locator("th.ord")).toHaveCount(columnas);
	// Las demás pestañas no cambian.
	await ir("/constructor");
	await expect(controles(page).excel).toHaveCount(1);
});

test("el servidor niega el Excel de Solicitudes", async ({ entrar, enDb }) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", { quita: [Permiso.SOLICITUDES_EXCEL] }),
	);
	const beto = await entrar("beto.lector");
	await beto.ir("/");
	const excel = await bajarExcel(beto);
	expect(await beto.enviar(excel)).toContain("90001");
	const ana = await entrar("ana.lectora");
	await ana.ir("/");
	const r = await ana.enviar(excel);
	expect(r).toContain("no tiene permiso");
	expect(r).not.toContain("90001");
});

test("Reportes sin sus funciones ni el primero", async ({ entrar, enDb }) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", {
			quita: [
				Permiso.REPORTES_PRODUCCION,
				Permiso.REPORTES_CREAR,
				Permiso.REPORTES_FILTROS,
				Permiso.REPORTES_COLUMNAS,
				Permiso.REPORTES_EXCEL,
			],
		}),
	);
	const { page, ir } = await entrar("ana.lectora");
	await ir("/constructor");
	await expect(page).toHaveURL(/rep=iniciativas/);
	await expect(page.locator(".rb-dd-t")).toHaveText("Reporte iniciativas");
	const { panel, columnas, excel } = controles(page);
	await ninguno(page.locator(".rb-crear-btn"), panel, columnas, excel);
	await page.locator("#rb-dd").click();
	const menu = page.locator(".rb-menu");
	await expect(menu).toContainText("Requerimientos priorizados");
	await expect(menu).not.toContainText("Reportes Producción");
	await expect(menu).not.toContainText("Mis reportes");
	// La URL no cambia los filtros propios del reporte, y uno guardado no se abre.
	await ir(
		`/constructor?rep=priorizados&q=uno&colf=${enUrl({ estado: ["Producción"] })}`,
	);
	await expect(page.locator("#tabla-reporte")).toContainText("90002");
	await expect(page.locator("#tabla-reporte")).not.toContainText("90001");
	await ir("/constructor?rep=g:abc");
	await expect(page).toHaveURL(/rep=iniciativas/);
});

test("sin ficha ni tareas", async ({ entrar, enDb }) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", {
			quita: [Permiso.DATOS_FICHA, Permiso.DATOS_TAREAS],
		}),
	);
	const beto = await entrar("beto.lector");
	await beto.ir("/");
	beto.llamadas.length = 0;
	await fichas(beto.page).filter({ hasText: "90002" }).click();
	await expect(beto.page.locator("dialog.fx")).toContainText("Tarea inventada");
	const respuestas = await Promise.all(
		beto.llamadas.map(async (l) => ({ l, r: await beto.enviar(l) })),
	);
	const ficha = respuestas.find(({ r }) => r.includes("Tarea inventada"))?.l;
	if (!ficha) throw new Error("No se encontró la llamada de la ficha.");

	const { page, ir, enviar } = await entrar("ana.lectora");
	await ir("/");
	await expect(main(page)).toContainText("90001");
	await ninguno(fichas(page), page.locator(".rp-tn"));
	expect(await page.content()).not.toContain("Tarea inventada");
	await page.locator("#cols-open").click();
	await expect(page.locator(".rp-pop")).not.toContainText("ícono");
	await page.keyboard.press("Escape");
	await page.locator("#filtros-toggle").click();
	await expect(page.locator("#segmentacion")).not.toContainText("Tareas");
	await ir("/?sol=90002");
	await expect(page.locator("dialog.fx")).toContainText("no tiene acceso");
	const r = await enviar(ficha);
	expect(r).toContain("no tiene permiso");
	expect(r).not.toContain("Tarea inventada");
	await ir("/constructor");
	await page.locator("#rb-dd").click();
	await expect(page.locator(".rb-menu")).not.toContainText("tareas pendientes");
	// La pestaña Tareas tiene su propio permiso.
	await ir("/tareas");
	await expect(main(page)).toContainText("90002");
});

test("Tareas, Resumen y Glosario sin sus funciones", async ({
	entrar,
	enDb,
}) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", {
			quita: [
				Permiso.TAREAS_BUSCADOR,
				Permiso.TAREAS_FILTROS,
				Permiso.TAREAS_COLUMNAS,
				Permiso.TAREAS_EXCEL,
				Permiso.RESUMEN_FILTROS,
				Permiso.RESUMEN_EXCEL,
				Permiso.GLOSARIO_BUSCADOR,
				Permiso.SOLICITUDES_VER,
			],
		}),
	);
	const { page, ir } = await entrar("ana.lectora");
	const { panel, excel } = controles(page);
	await ir(
		`/tareas?tv=todas&tq=zzz&tf=${enUrl({ equipo: ["Nadie"] })}&tcols=${enUrl(["id_tarea"])}`,
	);
	await expect(page.locator(".tp-fila")).toHaveCount(1);
	await ninguno(
		page.locator(".ts-bar"),
		page.locator("#cols-open"),
		panel,
		excel,
	);
	// Sin el permiso, las columnas de la URL no rigen.
	await page.locator(".tp-btn").click();
	await expect(page.locator(".tp-sub thead")).not.toContainText("ID tarea");
	await ir("/resumen?q=uno");
	await expect(main(page)).toContainText("De 2 solicitudes");
	await ninguno(panel, excel);
	await ir("/glosario?gq=zzz");
	await expect(page.locator(".gl-est")).toHaveCount(2);
	await ninguno(page.locator("#glo-q"), page.locator(".gl-ver"));
	// Una pestaña no permitida lleva a la primera que sí.
	await ir("/");
	await expect(page).toHaveURL(/\/resumen/);
});

test("una fecha sin permiso no sale del servidor", async ({ entrar, enDb }) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", { quita: [Permiso.FECHA_PRODUCCION] }),
	);
	const fecha = /17\/12\/2026|2026-12-17/;
	for (const [quien, laVe] of [
		["beto.lector", true],
		["ana.lectora", false],
	] as const) {
		const s = await entrar(quien);
		const recibido: Promise<string>[] = [];
		s.page.on("response", (r) => {
			if (
				/_serverFn/.test(r.url()) ||
				r.request().resourceType() === "document"
			)
				recibido.push(r.text().catch(() => ""));
		});
		await s.ir("/");
		await expect(
			s.page.locator("th", { hasText: "Fecha de producción" }),
		).toHaveCount(laVe ? 1 : 0);
		await bajarExcel(s);
		await s.ir("/constructor");
		await s.ir("/?sol=90001");
		await expect(s.page.locator("dialog.fx .fx-reg")).toBeVisible();
		const todo = (await Promise.all(recibido)).join("\n");
		expect(todo).toContain("90001");
		expect(fecha.test(todo), `${quien} recibe la fecha`).toBe(laVe);
	}
});
