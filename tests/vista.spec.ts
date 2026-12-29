// Vista previa: ver la web como otra persona, sin poder cambiar nada.

import { Permiso } from "#/lib/constants";
import {
	accion,
	confirmar,
	expect,
	ninguno,
	pestanas,
	type Sesion,
	test,
} from "./base";
import { CLAVE, crearRol, personalizar } from "./datos";

const barra = (s: Sesion) => s.page.locator(".vp");

async function ver(s: Sesion, quien: string) {
	await s.ir("/usuarios?rol=lector");
	await accion(s.page, "Vista previa", quien).click();
	await expect(barra(s)).toContainText(quien);
	await s.page.waitForLoadState("networkidle");
}
async function salir(s: Sesion) {
	await s.page
		.getByRole("button", { name: "Salir de la vista previa" })
		.click();
	await expect(barra(s)).toHaveCount(0);
	await s.page.waitForLoadState("networkidle");
}

test("muestra lo de esa persona y al salir vuelve a lo propio", async ({
	entrar,
	enDb,
}) => {
	await enDb((c) =>
		personalizar(c, "ana.lectora", {
			quita: [Permiso.RESUMEN_VER, Permiso.SOLICITUDES_EXCEL],
		}),
	);
	const jefa = await entrar("jefa.prueba");
	await ver(jefa, "Ana Lectora");
	await expect(barra(jefa)).toContainText("rol Lector");
	expect(await pestanas(jefa.page)).toEqual([
		"Solicitudes",
		"Reportes",
		"Tareas",
		"Glosario",
	]);
	await ninguno(
		jefa.page.locator("#descargar"),
		jefa.page.getByText("Cargar Archivo"),
	);
	await jefa.ir("/usuarios");
	await expect(jefa.page).not.toHaveURL(/usuarios/);
	await jefa.ir("/perfil");
	await expect(jefa.page.locator("main")).toContainText("ana.lectora");
	await salir(jefa);
	await expect(jefa.page).toHaveURL(/\/usuarios/);
	await expect(jefa.page.locator(".cu-yo")).toContainText("Jefa");
});

test("no guarda nada", async ({ entrar, enDb }) => {
	const jefa = await entrar("jefa.prueba");
	await jefa.ir("/usuarios?rol=lector");
	await accion(jefa.page, "Editar datos", "Beto Lector").click();
	await confirmar(jefa.page, "Guardar cambios");
	const editar = jefa.escritura("beto.lector");
	const antes = await enDb((c) =>
		c.query("select * from usuarios order by usuario"),
	);
	await ver(jefa, "Ana Lectora");
	expect(
		await jefa.enviar(editar, (c) => c.replace("Beto", "Cambiado")),
	).toContain("no se guarda");
	// Tampoco disfrazada de lectura.
	expect(await jefa.enviar({ ...editar, metodo: "GET", cuerpo: null })).toMatch(
		/^405/,
	);
	await jefa.ir("/perfil");
	const campos = jefa.page.locator("form input");
	await campos.nth(0).fill(CLAVE);
	await campos.nth(1).fill("OtraPrueba2026x");
	await campos.nth(2).fill("OtraPrueba2026x");
	await jefa.page.locator("form button[type=submit]").click();
	await expect(jefa.page.getByText("no se guarda ni se cambia")).toBeVisible();
	const despues = await enDb((c) =>
		c.query("select * from usuarios order by usuario"),
	);
	expect(despues.rows).toEqual(antes.rows);
});

test("Mis reportes de quien mira no se muestran ni se tocan", async ({
	entrar,
}) => {
	const jefa = await entrar("jefa.prueba");
	await jefa.ir("/constructor");
	const mios = JSON.stringify([
		{
			id: "x1",
			nombre: "Reporte de la jefa",
			creado: "2026-12-01",
			base: "produccion",
			cols: ["proyecto"],
			filtros: { q: "", colf: {}, fechaop: "o", ord: "" },
		},
	]);
	await jefa.page.evaluate((r) => localStorage.setItem("bp-reportes", r), mios);
	const menu = jefa.page.locator(".rb-menu");
	await jefa.ir("/constructor");
	await jefa.page.locator("#rb-dd").click();
	await expect(menu).toContainText("Reporte de la jefa");
	await ver(jefa, "Ana Lectora");
	await jefa.ir("/constructor");
	await jefa.page.locator("#rb-dd").click();
	await expect(menu).toContainText("Reportes Producción");
	await expect(menu).not.toContainText("Reporte de la jefa");
	expect(
		await jefa.page.evaluate(() => localStorage.getItem("bp-reportes")),
	).toBe(mios);
});

test("solo la abre quien gestiona usuarios", async ({ entrar, enDb }) => {
	const jefa = await entrar("jefa.prueba");
	await ver(jefa, "Ana Lectora");
	const abrir = jefa.escritura('"id"');
	// Ni otra vista dentro de una.
	expect(await jefa.enviar(abrir)).toMatch(/no se guarda|no tiene permiso/);

	const beto = await entrar("beto.lector");
	await beto.ir("/");
	expect(await beto.enviar(abrir)).toContain("no tiene permiso");
	// Ni poniendo la cookie a mano.
	const id = await enDb(
		async (c) =>
			(await c.query("select id from usuarios where usuario='ana.lectora'"))
				.rows[0].id as string,
	);
	const contexto = beto.page.context();
	await contexto.addCookies([
		{
			name: "bp_vista",
			value: id,
			url: new URL(beto.page.url()).origin,
			httpOnly: true,
		},
	]);
	await beto.ir("/");
	await expect(barra(beto)).toHaveCount(0);
	await expect(beto.page.locator(".cu-yo")).toContainText("Beto");
	expect((await contexto.cookies()).map((c) => c.name)).not.toContain(
		"bp_vista",
	);
});

test("no hay de administradores ni de quien puede más", async ({
	entrar,
	enDb,
}) => {
	await enDb((c) =>
		crearRol(
			c,
			"apoyo",
			"Apoyo",
			{ [Permiso.USUARIOS_EDITAR]: true, [Permiso.RESUMEN_VER]: false },
			["beto.lector"],
		),
	);
	const jefa = await entrar("jefa.prueba");
	const botones = (s: Sesion) =>
		s.page.getByRole("button", { name: /^Vista previa/ });
	for (const rol of ["admin", "root"]) {
		await jefa.ir(`/usuarios?rol=${rol}`);
		await expect(jefa.page.locator(".ur-persona")).toHaveCount(1);
		await expect(botones(jefa)).toHaveCount(0);
	}
	await ver(jefa, "Ana Lectora");
	const abrir = jefa.escritura('"id"');
	const beto = await entrar("beto.lector");
	await beto.ir("/usuarios?rol=lector");
	await expect(beto.page.locator(".ur-persona")).toHaveCount(1);
	await expect(botones(beto)).toHaveCount(0);
	expect(await beto.enviar(abrir)).toContain("No puedes abrir la vista previa");
});

test("termina si esa persona pasa a poder más, y al cerrar sesión", async ({
	entrar,
	enDb,
}) => {
	const jefa = await entrar("jefa.prueba");
	await ver(jefa, "Ana Lectora");
	await enDb((c) =>
		c.query("update usuarios set rol='admin' where usuario='ana.lectora'"),
	);
	await jefa.ir("/");
	await expect(barra(jefa)).toHaveCount(0);
	await expect(jefa.page.locator(".cu-yo")).toContainText("Jefa");
	await ver(jefa, "Beto Lector");
	await jefa.page.locator(".cu-yo").click();
	await jefa.page.getByRole("button", { name: "Cerrar sesión" }).click();
	await expect(jefa.page).toHaveURL(/login/);
	const cookies = await jefa.page.context().cookies();
	expect(cookies.filter((c) => c.name.startsWith("bp_"))).toEqual([]);
});

test("en celular no se desborda", async ({ entrar }) => {
	const jefa = await entrar("jefa.prueba", { ancho: 390, alto: 844 });
	await ver(jefa, "Ana Lectora");
	expect(
		await jefa.page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
});
