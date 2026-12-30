// Las reglas de permisos de src/lib/cuenta.ts, sin navegador ni base.

import { expect, test } from "@playwright/test";
import {
	alternarVista,
	colsPermitidas,
	filtrosPredeterminados,
	vistasDe,
} from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import {
	cubre,
	filtrosPermitidos,
	filtrosTareasPermitidos,
	IDS_PERMISO,
	otroReporte,
	permisosDe,
	tienePermiso,
} from "#/lib/cuenta";

const sin = (...ids: string[]) =>
	permisosDe(
		"lector",
		ids.map((permiso) => ({ permiso, permitido: false })),
	);
const todos = permisosDe("admin");
const deAdmin = (ids: readonly string[]) =>
	ids.filter((p) => p.startsWith("admin:"));

test("sin filas guardadas, un rol tiene todo menos lo de administración", () => {
	expect(new Set(IDS_PERMISO).size).toBe(IDS_PERMISO.length);
	expect(sin().permisos).toHaveLength(
		IDS_PERMISO.length - deAdmin(IDS_PERMISO).length,
	);
	expect(deAdmin(sin().permisos)).toEqual([]);
});

test("un administrador tiene todo aunque su rol tenga permisos quitados", () => {
	const p = permisosDe(
		"admin",
		IDS_PERMISO.map((permiso) => ({ permiso, permitido: false })),
	);
	expect([...p.permisos].sort()).toEqual([...IDS_PERMISO].sort());
});

test("lo personalizado manda sobre el rol", () => {
	const rol = [{ permiso: "constructor", permitido: false }];
	expect(tienePermiso(rol)(Permiso.REPORTES_VER)).toBe(false);
	expect(tienePermiso([])(Permiso.REPORTES_VER)).toBe(true);
	expect(
		tienePermiso(rol, [{ permiso: "constructor", permitido: true }])(
			Permiso.REPORTES_VER,
		),
	).toBe(true);
});

test("una función no rige sin aquello de lo que depende", () => {
	expect(
		sin(Permiso.SOLICITUDES_VER).permisos.filter((p) =>
			p.startsWith("detalle:"),
		),
	).toEqual([]);
	expect(sin(Permiso.DATOS_TAREAS).permisos).not.toContain(
		Permiso.REPORTES_PENDIENTES,
	);
	// Reportes sin ningún predeterminado no se ve.
	for (const p of [
		sin(
			Permiso.REPORTES_PRODUCCION,
			Permiso.REPORTES_INICIATIVAS,
			Permiso.REPORTES_PENDIENTES,
			Permiso.REPORTES_PRIORIZADOS,
		),
		sin(
			Permiso.REPORTES_PRODUCCION,
			Permiso.REPORTES_INICIATIVAS,
			Permiso.DATOS_TAREAS,
			Permiso.REPORTES_PRIORIZADOS,
		),
	]) {
		expect(p.pestanas).not.toContain("constructor");
		expect(p.permisos.filter((x) => x.startsWith("constructor:"))).toEqual([]);
	}
});

test("nadie cubre a quien puede más", () => {
	expect(cubre(todos, sin())).toBe(true);
	expect(cubre(sin(), todos)).toBe(false);
	expect(cubre(sin(), sin(Permiso.RESUMEN_VER))).toBe(true);
	for (const p of [
		Permiso.RESUMEN_VER,
		Permiso.FECHA_PRODUCCION,
		Permiso.DATOS_TAREAS,
	])
		expect(cubre(sin(p), sin())).toBe(false);
});

test("las columnas sin permiso se quitan", () => {
	expect(colsPermitidas(sin(Permiso.DATOS_TAREAS).columnas)).toEqual(
		colsPermitidas().filter((c) => c !== "tareas"),
	);
	expect(sin(Permiso.FECHA_FIN_QA).columnas).not.toContain("fecha_fin_qa");
});

test("un filtro que la persona no tiene a la vista no se aplica", () => {
	const f = {
		q: "x",
		colf: {
			estado: ["Desarrollo"],
			usuario: ["a"],
			tareas: ["Con pendientes"],
		},
		fechaop: "y" as const,
		ord: "-usuario",
		per: { c: "fecha_produccion" as const },
	};
	const en = (...ids: string[]) => filtrosPermitidos(f, "detalle", sin(...ids));
	expect(en()).toEqual(f);
	expect(en(Permiso.SOLICITUDES_FILTROS).colf).toEqual({
		estado: ["Desarrollo"],
	});
	expect(
		en(Permiso.SOLICITUDES_FILTROS, Permiso.SOLICITUDES_ESTADOS).colf,
	).toEqual({});
	expect(en(Permiso.SOLICITUDES_BUSCADOR).q).toBe("");
	expect(en(Permiso.SOLICITUDES_PERIODO).per).toBeUndefined();
	expect(en(Permiso.DATOS_TAREAS).colf).not.toHaveProperty("tareas");
	expect(
		filtrosPermitidos(f, "resumen", sin(Permiso.RESUMEN_FILTROS)).colf,
	).toEqual({});
	// Sin panel, un reporte predeterminado usa los suyos.
	const sinPanel = sin(Permiso.REPORTES_FILTROS);
	expect(
		filtrosPermitidos(f, "constructor", sinPanel, "priorizados").colf,
	).toEqual(filtrosPredeterminados("priorizados"));
	expect(
		filtrosTareasPermitidos(
			{
				tv: "todas",
				tq: "z",
				tf: { equipo: ["a"] },
				tfa: "2026-01-01",
				tfb: "",
				tsin: true,
				tord: "tarea",
			},
			sin(Permiso.TAREAS_BUSCADOR, Permiso.TAREAS_FILTROS),
		),
	).toEqual({
		tv: "pend",
		tq: "",
		tf: {},
		tfa: "",
		tfb: "",
		tsin: false,
		tord: "tarea",
	});
});

test("un reporte no permitido lleva al primero que sí", () => {
	expect(otroReporte(undefined, sin())).toBeNull();
	expect(otroReporte("pases", sin(Permiso.REPORTES_PRODUCCION))).toBe(
		"iniciativas",
	);
	expect(otroReporte("g:1", sin(Permiso.REPORTES_CREAR))).toBe("produccion");
	expect(otroReporte("g:1", sin(Permiso.REPORTES_PRODUCCION))).toBeNull();
	expect(otroReporte("pendientes", sin(Permiso.DATOS_TAREAS))).toBe(
		"produccion",
	);
});

test("las vistas de Tareas se suman y sin ninguna queda Todas", () => {
	expect(alternarVista("pend", "sin")).toBe("sin-pend");
	expect(alternarVista("sin-pend", "pend")).toBe("sin");
	expect(alternarVista("sin", "sin")).toBe("todas");
	expect(alternarVista("todas", "conc")).toBe("conc");
	expect(alternarVista("sin-pend", "todas")).toBe("todas");
	expect(vistasDe("pend")).toEqual(["pend"]);
	expect(vistasDe("nada")).toEqual(["todas"]);
});
