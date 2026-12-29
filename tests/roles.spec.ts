// Entrar, usuarios, roles y permisos en la pantalla Usuarios, y los intentos de
// saltarse sus reglas llamando directo al servidor.

import { Permiso } from "#/lib/constants";
import {
	accion,
	casilla,
	confirmar,
	dialogo,
	expect,
	guardado,
	pestanas,
	type Sesion,
	test,
} from "./base";
import { CLAVE, crearRol, personalizar } from "./datos";

const TODAS = ["Solicitudes", "Resumen", "Reportes", "Tareas", "Glosario"];
const titulo = (s: Sesion, nombre: string) =>
	expect(
		s.page.getByRole("heading", { name: nombre, exact: true }),
	).toBeVisible();

// Un rol que gestiona usuarios y roles, pero no ve el Resumen.
const GERENCIA = {
	[Permiso.USUARIOS_EDITAR]: true,
	[Permiso.ROLES_EDITAR]: true,
	[Permiso.RESUMEN_VER]: false,
};

test("entra con su contraseña y no con otra", async ({ page }) => {
	const campos = page.locator("form input");
	const enviar = page.locator("form button[type=submit]");
	await page.goto("/tareas", { waitUntil: "networkidle" });
	await expect(page).toHaveURL(/login\?volver/);
	await campos.nth(0).fill("ana.lectora");
	await campos.nth(1).fill("NoEsLaClave2026");
	await enviar.click();
	await expect(page.getByRole("alert")).toBeVisible();
	await expect(page).toHaveURL(/login/);
	await campos.nth(1).fill(CLAVE);
	await enviar.click();
	await expect(page).toHaveURL(/\/tareas/);
	await expect(page.locator(".cu-yo")).toContainText("Ana");
});

test("un lector no entra a Usuarios", async ({ entrar }) => {
	const ana = await entrar("ana.lectora");
	await ana.ir("/usuarios");
	expect(new URL(ana.page.url()).pathname).toBe("/");
});

test("crea un rol copiando otro y mueve a una persona", async ({ entrar }) => {
	const jefa = await entrar("jefa.prueba");
	const { page } = jefa;
	await jefa.ir("/usuarios?rol=lector");
	await page.getByRole("button", { name: "+ Nuevo rol" }).click();
	const crear = dialogo(page).getByRole("button", { name: "Crear rol" });
	await crear.click();
	await expect(dialogo(page)).toContainText("Escribe el nombre del rol");
	await dialogo(page).getByLabel("Nombre del rol").fill("lector");
	await crear.click();
	await expect(dialogo(page)).toContainText("Ya hay un rol");
	await dialogo(page).getByLabel("Nombre del rol").fill("Gerencia");
	await confirmar(page, "Crear rol");
	await titulo(jefa, "Rol Gerencia");
	await expect(page.locator(".ur-rol[aria-current]")).toContainText("36 de 40");

	// Varias casillas seguidas.
	await casilla(page, "Resumen", "Ver la pestaña").uncheck();
	await casilla(page, "Glosario", "Ver la pestaña").uncheck();
	await casilla(page, "Administración", "Cargar Archivo").check();
	await guardado(page);
	await page.waitForLoadState("networkidle");
	await page.reload({ waitUntil: "networkidle" });
	await expect(casilla(page, "Resumen", "Ver la pestaña")).not.toBeChecked();
	await expect(casilla(page, "Glosario", "Ver la pestaña")).not.toBeChecked();
	await expect(casilla(page, "Administración", "Cargar Archivo")).toBeChecked();

	await page
		.getByLabel("Agregar a alguien al rol Gerencia")
		.selectOption({ label: "ana.lectora (Ana Lectora, Lector)" });
	await expect(dialogo(page)).toContainText(
		"deja el rol Lector y pasa a Gerencia",
	);
	await confirmar(page, "Cambiar de rol");
	await expect(page.locator(".ur-personas")).toContainText("ana.lectora");
	const ana = await entrar("ana.lectora");
	await ana.ir("/");
	expect(await pestanas(ana.page)).toEqual([
		"Solicitudes",
		"Reportes",
		"Tareas",
	]);
	await expect(ana.page.getByText("Cargar Archivo").first()).toBeVisible();
});

test("renombra un rol y solo elimina uno sin personas", async ({
	entrar,
	enDb,
}) => {
	await enDb((c) => crearRol(c, "gerencia", "Gerencia", {}, ["ana.lectora"]));
	await enDb((c) => crearRol(c, "vacio", "Vacío", {}));
	const jefa = await entrar("jefa.prueba");
	const { page } = jefa;
	await jefa.ir("/usuarios?rol=gerencia");
	await page.getByRole("button", { name: "Cambiar nombre" }).click();
	await dialogo(page).getByLabel("Nombre del rol").fill("Gerencia TI");
	await confirmar(page, "Cambiar nombre");
	await titulo(jefa, "Rol Gerencia TI");
	await page.getByRole("button", { name: "Eliminar rol" }).click();
	await expect(dialogo(page)).toContainText("tiene 1 persona");
	await expect(
		dialogo(page).getByRole("button", { name: "Eliminar rol" }),
	).toHaveCount(0);
	await confirmar(page, "Entendido");
	await jefa.ir("/usuarios?rol=vacio");
	await page.getByRole("button", { name: "Eliminar rol" }).click();
	await confirmar(page, "Eliminar rol");
	await expect(page.locator(".ur-lado")).not.toContainText("Vacío");
});

test("un rol no se queda sin pestañas", async ({ entrar, enDb }) => {
	await enDb((c) =>
		crearRol(c, "gerencia", "Gerencia", {
			detalle: false,
			resumen: false,
			constructor: false,
			tareas: false,
		}),
	);
	const { page, ir } = await entrar("jefa.prueba");
	await ir("/usuarios?rol=gerencia");
	const ultima = casilla(page, "Glosario", "Ver la pestaña");
	await ultima.click();
	await expect(page.getByRole("group", { name: "Glosario" })).toContainText(
		"al menos una pestaña",
	);
	await expect(ultima).toBeChecked();
});

test("lo personalizado no sigue al rol; al volver al rol, sí", async ({
	entrar,
}) => {
	const jefa = await entrar("jefa.prueba");
	const ana = await entrar("ana.lectora");
	const { page } = jefa;
	const abrir = () => accion(page, "Permisos", "Ana Lectora").click();
	await jefa.ir("/usuarios?rol=lector");
	await abrir();
	await page.getByRole("radio", { name: /Personalizados/ }).check();
	await page
		.getByRole("checkbox", {
			name: "Ana Lectora: Administración, Cargar Archivo",
		})
		.check();
	await confirmar(page, "Guardar permisos");
	await expect(page.locator(".ur-rol-abierto")).toContainText(
		"menos para 1 persona",
	);
	await casilla(page, "Tareas", "Ver la pestaña").uncheck();
	await guardado(page);
	await ana.ir("/");
	expect(await pestanas(ana.page)).toEqual(TODAS);
	await expect(ana.page.getByText("Cargar Archivo").first()).toBeVisible();

	await abrir();
	await page.getByRole("radio", { name: /Los del rol/ }).check();
	await confirmar(page, "Guardar permisos");
	await ana.ir("/");
	expect(await pestanas(ana.page)).toEqual(TODAS.filter((t) => t !== "Tareas"));
	await expect(ana.page.getByText("Cargar Archivo")).toHaveCount(0);
	await casilla(page, "Tareas", "Ver la pestaña").check();
	await guardado(page);
	await ana.ir("/");
	expect(await pestanas(ana.page)).toEqual(TODAS);
});

test("cambiar de rol borra lo personalizado", async ({ entrar, enDb }) => {
	await enDb((c) => crearRol(c, "gerencia", "Gerencia", {}));
	await enDb((c) =>
		personalizar(c, "ana.lectora", { quita: [Permiso.RESUMEN_VER] }),
	);
	const { page, ir } = await entrar("jefa.prueba");
	await ir("/usuarios?rol=lector");
	await accion(page, "Editar datos", "Ana Lectora").click();
	await dialogo(page).getByLabel("Rol").selectOption("gerencia");
	await expect(dialogo(page)).toContainText(
		"pierde sus permisos personalizados",
	);
	await confirmar(page, "Guardar cambios");
	const ana = await entrar("ana.lectora");
	await ana.ir("/");
	expect(await pestanas(ana.page)).toEqual(TODAS);
});

test("quien gestiona sin ser administrador no pasa de lo suyo", async ({
	entrar,
	enDb,
}) => {
	await enDb((c) =>
		crearRol(c, "gerencia", "Gerencia", GERENCIA, ["beto.lector"]),
	);
	const beto = await entrar("beto.lector");
	const { page, ir } = beto;
	const abierto = page.locator(".ur-rol-abierto");
	await ir("/usuarios?rol=lector");
	await expect(abierto).toContainText("Tiene permisos que tú no tienes");
	await expect(page.locator(".ur-persona .rp-link")).toHaveCount(0);
	await ir("/usuarios?rol=admin");
	await expect(page.locator(".ur-persona")).toHaveCount(1);
	await expect(page.locator(".ur-persona .rp-link")).toHaveCount(0);
	await ir("/usuarios?rol=gerencia");
	await expect(abierto).toContainText("Es tu rol");
	await expect(page.locator(".ur-casilla input:enabled")).toHaveCount(0);
	await page.getByRole("button", { name: "+ Nuevo rol" }).click();
	await expect(dialogo(page).locator("select option")).toHaveText(["Gerencia"]);
	await dialogo(page).getByLabel("Nombre del rol").fill("Apoyo");
	await confirmar(page, "Crear rol");
	await titulo(beto, "Rol Apoyo");
	await expect(
		casilla(page, "Administración", "Cargar Archivo"),
	).toBeDisabled();
	await expect(casilla(page, "Resumen", "Ver la pestaña")).toBeDisabled();
	await expect(casilla(page, "Tareas", "Ver la pestaña")).toBeEnabled();
});

test("el servidor rechaza darse más permisos", async ({ entrar, enDb }) => {
	await enDb((c) =>
		crearRol(c, "gerencia", "Gerencia", GERENCIA, ["beto.lector"]),
	);
	// Igual a Gerencia pero sin gestionar: Beto alcanza a tocarlo.
	await enDb((c) =>
		crearRol(c, "apoyo", "Apoyo", { [Permiso.RESUMEN_VER]: false }, [
			"ana.lectora",
		]),
	);
	const jefa = await entrar("jefa.prueba");
	const beto = await entrar("beto.lector");

	await beto.ir("/usuarios?rol=apoyo");
	await casilla(beto.page, "Tareas", "Ver la pestaña").uncheck();
	await guardado(beto.page);
	const permisos = beto.escritura("permitido");
	// Las llamadas de rol salen de la pantalla de la jefa: mover a Ana y a Beto.
	const mover = async (rol: string, a: string, quien: string) => {
		await jefa.ir(`/usuarios?rol=${rol}`);
		await jefa.page
			.getByLabel(`Agregar a alguien al rol ${a}`)
			.selectOption({ label: quien });
		await confirmar(jefa.page, "Cambiar de rol");
		return jefa.escritura(`"${rol}"`);
	};
	const aAna = await mover(
		"gerencia",
		"Gerencia",
		"ana.lectora (Ana Lectora, Apoyo)",
	);
	const aBeto = await mover(
		"apoyo",
		"Apoyo",
		"beto.lector (Beto Lector, Gerencia)",
	);
	await enDb(async (c) => {
		await c.query(
			"update usuarios set rol='gerencia' where usuario='beto.lector'",
		);
		await c.query(
			"update usuarios set rol='apoyo' where usuario='ana.lectora'",
		);
	});
	const foto = () =>
		enDb(async (c) => [
			(await c.query("select usuario, rol from usuarios order by 1")).rows,
			(
				await c.query(
					"select rol, permiso, permitido from permisos_rol order by 1, 2",
				)
			).rows,
		]);
	const antes = await foto();
	const cambia = (de: string, a: string) => (c: string) => {
		const r = c.replaceAll(`"${de}"`, `"${a}"`);
		if (r === c) throw new Error(`"${de}" no está en lo que se envía: ${c}`);
		return r;
	};
	const no = /tú no tienes|t.{1,8} no tienes|permisos que t|propio rol/;

	// Permisos: uno que no tiene, su propio rol, uno que puede más, uno inexistente.
	expect(
		await beto.enviar(permisos, (c) =>
			cambia(
				"tareas",
				Permiso.ARCHIVO_CARGAR,
			)(c).replace('{"t":2,"s":3}', '{"t":2,"s":2}'),
		),
	).toMatch(no);
	expect(await beto.enviar(permisos, cambia("apoyo", "gerencia"))).toMatch(no);
	expect(await beto.enviar(permisos, cambia("apoyo", "lector"))).toMatch(no);
	expect(await beto.enviar(permisos, cambia("apoyo", "no-existe"))).toContain(
		"ya no existe",
	);
	// Roles: hacer administrador a otro o a sí mismo; root no lo asigna nadie.
	expect(await beto.enviar(aAna, cambia("gerencia", "admin"))).toMatch(
		/Ese rol tiene permisos/,
	);
	for (const rol of ["admin", "root"])
		expect(await beto.enviar(aBeto, cambia("apoyo", rol))).toMatch(no);
	expect(await jefa.enviar(aBeto, cambia("apoyo", "root"))).toMatch(no);
	// El rol Administrador no se edita, ni por un administrador.
	expect(await jefa.enviar(permisos, cambia("apoyo", "admin"))).toContain(
		"siempre tiene todos",
	);
	expect(await foto()).toEqual(antes);

	// Un lector no cambia a nadie, y lo que sí se alcanza funciona.
	const ana = await entrar("ana.lectora");
	await ana.ir("/");
	expect(await ana.enviar(aBeto)).toContain("no tiene permiso");
	expect(await foto()).toEqual(antes);
	expect(await beto.enviar(aAna)).toMatch(/^200/);
	expect(await foto()).not.toEqual(antes);
});

test("crea un usuario, le resetea la contraseña y lo bloquea", async ({
	entrar,
	page: nuevo,
}) => {
	const jefa = await entrar("jefa.prueba");
	const { page } = jefa;
	const d = dialogo(page);
	const entra = async (clave: string) => {
		await nuevo.goto("/login", { waitUntil: "networkidle" });
		await nuevo.locator("form input").nth(0).fill("zoe.nueva");
		await nuevo.locator("form input").nth(1).fill(clave);
		await nuevo.locator("form button[type=submit]").click();
		await expect(nuevo.locator(".cu-yo")).toContainText("Zoe");
	};
	await jefa.ir("/usuarios?rol=lector");
	await page.getByRole("button", { name: "+ Nuevo usuario" }).click();
	await d.getByLabel("Nombre").fill("Zoe");
	await d.getByLabel("Apellido").fill("Nueva");
	await expect(d.getByLabel("Usuario")).toHaveValue("zoe.nueva");
	await d.getByRole("button", { name: "Crear usuario" }).click();
	const primera = await d.locator("code").innerText();
	await confirmar(page, "Listo");
	await entra(primera);

	await accion(page, "Resetear contraseña", "Zoe Nueva").click();
	await d.getByRole("button", { name: "Generar contraseña nueva" }).click();
	const segunda = await d.locator("code").innerText();
	expect(segunda).not.toBe(primera);
	await confirmar(page, "Listo");
	await nuevo.goto("/", { waitUntil: "networkidle" });
	await expect(nuevo).toHaveURL(/login/);
	await entra(segunda);

	await accion(page, "Bloquear", "Zoe Nueva").click();
	await confirmar(page, "Bloquear");
	await expect(accion(page, "Desbloquear", "Zoe Nueva")).toBeVisible();
	await nuevo.goto("/", { waitUntil: "networkidle" });
	await expect(nuevo).toHaveURL(/login/);
});

test("el buscador lleva a la persona", async ({ entrar }) => {
	const { page, ir } = await entrar("jefa.prueba");
	await ir("/usuarios?rol=admin");
	await page.getByLabel("Buscar por usuario o correo").fill("BETO");
	await page.locator(".ur-roles .ur-rol", { hasText: "beto.lector" }).click();
	await expect(
		page.locator(".ur-persona.on", { hasText: "beto.lector" }),
	).toHaveCount(1);
});

test("la pantalla no se desborda en celular", async ({ entrar }) => {
	const { page, ir } = await entrar("jefa.prueba", { ancho: 390, alto: 844 });
	await ir("/usuarios?rol=lector");
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth,
		),
	).toBe(true);
});
