// Hojas de "Descargar Excel" que muestran lo mismo que la pestaña: las mismas
// columnas, en el mismo orden y con los mismos valores (a pedido del dueño,
// 2026-12-29). Las arma cada ruta con los datos que ya están en pantalla; las de
// registros (Solicitudes y Reportes) usan la del original.

import {
	colorDeSerie,
	MESES,
	tablaEquipos,
} from "#/components/reporteria/Graficos";
import {
	type ColTarea,
	colorEstado,
	esVacio,
	type FilaTarea,
	fmt,
	type GrupoTareas,
	pct,
	TS_LBL,
	tsElim,
	WIDE,
} from "#/lib/balas";
import type { Resumen } from "#/server/balas";
import { bpXlsx } from "./original/xlsx.js";

type Valor = string | number;
type Columna = {
	t: string;
	ancho: number;
	tipo?: "texto" | "id" | "largo" | "fecha" | "num" | "pct";
};
export type HojaVista = {
	nombre: string;
	titulo: string;
	nota: string;
	cols: Columna[];
	filas: Valor[][];
	// Usa la primera columna como etiquetas. "apiladas" deja fuera la última, que
	// es el total.
	grafico?: {
		tipo: "dona" | "columnas" | "barras" | "apiladas";
		colores: string[];
	};
};
export type LibroVista = {
	modo: "vista";
	nombre: string;
	hojas: HojaVista[];
	// Lo que se avisa al terminar.
	listo: string;
	// Si la pestaña no usa los filtros de solicitudes (Tareas), los suyos.
	filtros?: string[];
};

// --- Contenido de cada hoja -------------------------------------------------------

const cuantos = (n: number, uno: string, varios: string) =>
	`${fmt(n)} ${n === 1 ? uno : varios}`;
const limpio = (v: string) => (esVacio(v) ? "" : v);

// Tareas: una fila por tarea, con la solicitud a la que pertenece y las columnas
// elegidas en "Columnas visibles".
const COL_TAREA: Record<ColTarea, Omit<Columna, "t">> = {
	tarea: { ancho: 46, tipo: "largo" },
	equipo: { ancho: 16 },
	Responsable: { ancho: 18 },
	estado_tarea_solicitud: { ancho: 16 },
	fecha_fin_tarea: { ancho: 13, tipo: "fecha" },
	Comentarios: { ancho: 60, tipo: "largo" },
	flag_eliminado: { ancho: 12 },
	id_tarea: { ancho: 14 },
	id_solicitud_equipo: { ancho: 16 },
};
export function hojaTareas(
	grupos: GrupoTareas[],
	cols: readonly ColTarea[],
): HojaVista {
	const n = grupos.reduce((s, g) => s + g.tareas.length, 0);
	const pend = grupos.reduce((s, g) => s + g.pend, 0);
	// En pantalla las eliminadas se ven tachadas; aquí se dice junto al estado o, si
	// no se ve, junto a la tarea.
	const marca: ColTarea = cols.includes("estado_tarea_solicitud")
		? "estado_tarea_solicitud"
		: "tarea";
	const valor = (r: FilaTarea, c: ColTarea) =>
		(c === "estado_tarea_solicitud" && esVacio(r[c])
			? "Sin estado"
			: limpio(r[c])) + (c === marca && tsElim(r) ? " (eliminada)" : "");
	return {
		nombre: "Tareas",
		titulo: "Tareas",
		nota: `${cuantos(grupos.length, "solicitud o tema", "solicitudes o temas")} · ${cuantos(n, "tarea", "tareas")} · ${cuantos(pend, "pendiente", "pendientes")}`,
		cols: [
			{ t: "Solicitud", ancho: 12, tipo: "id" },
			{ t: "Nombre de la solicitud", ancho: 42, tipo: "largo" },
			{ t: "Tareas pendientes", ancho: 12, tipo: "num" },
			...cols.map((c) => ({ t: TS_LBL[c], ...COL_TAREA[c] })),
		],
		filas: grupos.flatMap((g) =>
			g.tareas.map((r) => [
				g.solicitud || "Sin SOL",
				g.nombre || "Sin nombre",
				g.pend,
				...cols.map((c) => valor(r, c)),
			]),
		),
	};
}

// Reporte tareas pendientes: cada registro con sus tareas pendientes al lado (en
// pantalla van debajo), una fila por tarea. `rows` ya viene así del servidor.
export function hojaPendientes(
	titulo: string,
	rows: Record<string, Valor>[],
	cols: readonly string[],
	heads: Record<string, string>,
): HojaVista {
	const deTarea: [string, Columna][] = [
		["t:id_tarea", { t: "ID tarea", ancho: 13 }],
		["t:tarea", { t: "Tarea", ancho: 46, tipo: "largo" }],
		["t:estado_tarea_solicitud", { t: "Estado de la tarea", ancho: 16 }],
		["t:fecha_fin_tarea", { t: "Fecha fin", ancho: 13, tipo: "fecha" }],
		["t:Responsable", { t: "Responsable", ancho: 18 }],
		[
			"t:Comentarios",
			{ t: "Comentarios de la tarea", ancho: 60, tipo: "largo" },
		],
	];
	const todas: [string, Columna][] = [
		...cols.map((c): [string, Columna] => {
			const t = heads[c] ?? c;
			if (c === "id_solicitud") return [c, { t, ancho: 12, tipo: "id" }];
			if (c.startsWith("fecha")) return [c, { t, ancho: 14, tipo: "fecha" }];
			if (WIDE.has(c)) return [c, { t, ancho: 46, tipo: "largo" }];
			return [c, { t, ancho: Math.max(12, Math.min(28, t.length + 4)) }];
		}),
		...deTarea,
	];
	const registros = new Set(rows.map((r) => r.fila)).size;
	const tareas = rows.filter((r) => r["t:id_tarea"]).length;
	return {
		nombre: "Tareas pendientes",
		titulo,
		nota: `${cuantos(registros, "registro", "registros")} · ${cuantos(tareas, "tarea pendiente", "tareas pendientes")}, una por fila`,
		cols: todas.map(([, c]) => c),
		filas: rows.map((r) => todas.map(([k]) => r[k] ?? "")),
	};
}

// Resumen: una hoja por cuadro de la pestaña, con sus mismos números y gráfico.
export function hojasResumen(d: Resumen): HojaVista[] {
	const prd = d.porEstado.find((r) => r.estado === "Producción");
	const eq = tablaEquipos(d.porDirigido);
	const n: Columna = { t: "Registros", ancho: 12, tipo: "num" };
	return [
		{
			nombre: "Por estado",
			titulo: "Registros por estado de hoy",
			nota: `De ${fmt(d.unicas)} solicitudes en la vista, el ${pct(prd?.pct ?? 0)} de los registros ya está en Producción · ${fmt(d.filtradas)} registros`,
			cols: [
				{ t: "Estado", ancho: 26 },
				n,
				{ t: "% del total", ancho: 12, tipo: "pct" },
			],
			filas: d.porEstado.map((r) => [r.estado, r.n, r.pct]),
			grafico: {
				tipo: "dona",
				colores: d.porEstado.map((r) => colorEstado(r.estado)),
			},
		},
		{
			nombre: "Pases por mes",
			titulo: "Pases a producción por mes",
			nota: "Registros con fecha de producción, últimos 24 meses con datos",
			cols: [
				{ t: "Mes", ancho: 14 },
				{ t: "Pases", ancho: 12, tipo: "num" },
			],
			filas: d.porMes.map((r) => {
				const [y, m] = r.mes.split("-");
				return [`${MESES[+m - 1]} ${y}`, r.n];
			}),
			grafico: { tipo: "columnas", colores: ["#00a36c"] },
		},
		{
			nombre: "Por equipo y estado",
			titulo: "Registros por equipo y estado",
			nota: "Cada barra suma los registros del equipo",
			cols: [
				{ t: "Equipo", ancho: 22 },
				...eq.estados.map(
					(t): Columna => ({
						t,
						ancho: Math.max(12, t.length + 4),
						tipo: "num",
					}),
				),
				{ t: "Total del equipo", ancho: 16, tipo: "num" },
			],
			filas: eq.equipos.map((e) => {
				const v = eq.estados.map((s) => eq.n(e, s));
				return [e, ...v, v.reduce((a, b) => a + b, 0)];
			}),
			grafico: { tipo: "apiladas", colores: eq.estados.map(colorDeSerie) },
		},
		{
			nombre: "Por proyecto",
			titulo: "Registros por proyecto",
			nota: "Solo filas con proyecto asignado",
			cols: [{ t: "Proyecto", ancho: 34 }, n],
			filas: d.porProyecto.map((r) => [r.proyecto, r.n]),
			grafico: { tipo: "barras", colores: ["#0071ce"] },
		},
		{
			nombre: "Top 10 solicitantes",
			titulo: "Top 10 solicitantes",
			nota: "Registros por usuario en la vista actual",
			cols: [{ t: "Usuario", ancho: 30 }, n],
			filas: d.topUsuarios.map((r) => [r.usuario, r.n]),
			grafico: { tipo: "barras", colores: ["#002849"] },
		},
	];
}

// --- Escritura ---------------------------------------------------------------------

type Hoja = {
	tab: string | null;
	zoom?: number;
	widths: number[];
	heights: Record<number, number>;
	merges: string[];
	freeze: { row: number; col: number } | null;
	table: { name: string; ref: string; cols: string[]; style: string } | null;
	cf: unknown[];
	charts: unknown[];
};
type Estilos = {
	s: (o: object) => number;
	dxf: (o: object) => number;
};
const X = bpXlsx as {
	mkStyles: () => Estilos;
	mkSheet: (nombre: string) => Hoja;
	put: (sh: Hoja, r: number, c: number, v: Valor, s: number) => void;
	workbook: (h: Hoja[], st: Estilos, props: { title: string }) => Blob;
	serial: (v: string) => number | null;
	ref: (c: number, r: number) => string;
	absRef: (h: string, c1: number, r1: number, c2: number, r2: number) => string;
};

const NAVY = "#002849";
// Fila del encabezado de la tabla (desde 0), como en la hoja del original.
const CAB = 3;

export function escribirLibro(libro: LibroVista, filtros: string[]): Blob {
	const st = X.mkStyles();
	const f = libro.filtros ?? filtros;
	const ahora = new Date();
	const pie = `Generado el ${ahora.toLocaleDateString("es-PE")} ${ahora.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })} · ${f.length ? `Filtros: ${f.join(" · ")}` : "Sin filtros"}`;
	const titulo = st.s({
		font: { b: 1, sz: 16, color: "#FFFFFF" },
		fill: NAVY,
		align: { v: "center", indent: 1 },
	});
	const nota = st.s({
		font: { sz: 9, color: "#A9DCF5" },
		fill: NAVY,
		align: { v: "center", indent: 1 },
	});
	const cab = st.s({
		font: { b: 1, sz: 10, color: "#FFFFFF" },
		fill: NAVY,
		align: { v: "center", wrap: 1 },
	});
	const base = { font: { sz: 10 }, align: { v: "top" } };
	const estilo: Record<NonNullable<Columna["tipo"]>, number> = {
		texto: st.s(base),
		id: st.s({ ...base, font: { b: 1, sz: 10, color: "#0071CE" } }),
		largo: st.s({ ...base, align: { v: "top", wrap: 1 } }),
		fecha: st.s({
			...base,
			numFmt: "dd/mm/yyyy",
			align: { h: "center", v: "top" },
		}),
		num: st.s({ ...base, numFmt: "#,##0" }),
		pct: st.s({ ...base, numFmt: "0.0%" }),
	};

	const hojas = libro.hojas.map((h, i) => {
		const sh = X.mkSheet(h.nombre);
		sh.tab = "#FCD700";
		sh.widths = h.cols.map((c) => c.ancho);
		const nc = h.cols.length;
		// Con gráfico, la banda del título llega hasta donde él termina.
		const banda = h.grafico ? nc + 9 : nc;
		for (const [r, texto, s, alto] of [
			[0, h.titulo, titulo, 32],
			[1, `${h.nota} · ${pie}`, nota, 20],
		] as const) {
			for (let c = 0; c < banda; c++) X.put(sh, r, c, c ? "" : texto, s);
			sh.merges.push(`${X.ref(0, r)}:${X.ref(banda - 1, r)}`);
			sh.heights[r] = alto;
		}

		// Una tabla de Excel no admite encabezados repetidos.
		const usados = new Set<string>();
		const nombres = h.cols.map(({ t }) => {
			let k = t;
			for (let j = 2; usados.has(k.toLowerCase()); j++) k = `${t} ${j}`;
			usados.add(k.toLowerCase());
			return k;
		});
		nombres.forEach((t, c) => {
			X.put(sh, CAB, c, t, cab);
		});
		sh.heights[CAB] = 30;
		const filas = h.filas.length ? h.filas : [h.cols.map(() => "")];
		filas.forEach((fila, j) => {
			h.cols.forEach(({ tipo = "texto" }, c) => {
				const v = fila[c];
				const dia =
					tipo === "fecha" && typeof v === "string" ? X.serial(v) : null;
				X.put(
					sh,
					CAB + 1 + j,
					c,
					dia ?? v,
					tipo === "fecha" && dia === null ? estilo.texto : estilo[tipo],
				);
			});
		});
		const ultima = CAB + filas.length;
		sh.table = {
			name: `Tabla${i + 1}`,
			ref: `${X.ref(0, CAB)}:${X.ref(nc - 1, ultima)}`,
			cols: nombres,
			style: "TableStyleLight9",
		};
		sh.freeze = { row: CAB + 1, col: 0 };

		if (h.grafico && h.filas.length) {
			const { tipo, colores } = h.grafico;
			const etiquetas = h.filas.map((x) => String(x[0]));
			const series =
				tipo === "apiladas" ? h.cols.slice(1, -1).map((_, j) => j + 1) : [1];
			sh.charts.push({
				type: {
					dona: "doughnut",
					columnas: "col",
					barras: "bar",
					apiladas: "bar",
				}[tipo],
				stacked: tipo === "apiladas",
				// Apiladas, los números de los tramos chicos se encimarían.
				labels: tipo !== "apiladas",
				title: h.titulo,
				legend: tipo === "dona" ? "r" : undefined,
				gap: 45,
				at: [
					nc + 1,
					CAB,
					nc + 9,
					CAB + Math.max(20, Math.ceil(h.filas.length * 1.4)),
				],
				series: series.map((c, j) => ({
					name: nombres[c],
					catRef: X.absRef(h.nombre, 0, CAB + 1, 0, ultima),
					valRef: X.absRef(h.nombre, c, CAB + 1, c, ultima),
					cats: etiquetas,
					vals: h.filas.map((x) => x[c]),
					...(tipo === "dona" ? { colors: colores } : { color: colores[j] }),
				})),
			});
		}
		return sh;
	});
	return X.workbook(hojas, st, { title: libro.nombre });
}
