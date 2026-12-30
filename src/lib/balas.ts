// Reglas de la web original (efectibank-reporteria-excel-v2) portadas tal cual:
// columnas, etiquetas, filtros por columna (colf), orden y formatos. Se usan en
// el servidor para filtrar y en el cliente para mostrar. Los nombres de campo son
// los del original (id_solicitud, dirigido, Comentario…), así el estado de la URL
// es el mismo que guardaba esa web.

import { z } from "zod";

// --- Columnas ----------------------------------------------------------------

export const COLS = [
	"id_solicitud_equipo",
	"id_solicitud",
	"tareas",
	"fecha_ultimo_ingreso",
	"dirigido",
	"proyecto",
	"nombre_solicitud",
	"resumen_solicitud",
	"area",
	"negocio",
	"usuario",
	"estado",
	"fecha_tentativa_producción",
	"fecha_requerida",
	"fecha_tentativa_ti",
	"fecha_inicio_desarrollo",
	"fecha_fin_desarrollo",
	"fecha_fin_qa",
	"fecha_fin_uat",
	"fecha_produccion",
	"flag_requiere_comunicacion",
	"responsable_comunicacion",
	"flag_comite",
	"Comentario",
	"flag_eliminado",
] as const;
export type Col = (typeof COLS)[number];

export const LABELS: Record<Col, string> = {
	id_solicitud_equipo: "ID registro",
	id_solicitud: "Solicitud",
	tareas: "Tareas",
	fecha_ultimo_ingreso: "Fecha último ingreso",
	dirigido: "Equipo",
	proyecto: "Proyecto",
	nombre_solicitud: "Nombre de la solicitud",
	resumen_solicitud: "Resumen",
	area: "Área",
	negocio: "Negocio",
	usuario: "Usuario",
	estado: "Estado",
	fecha_requerida: "Fecha requerida",
	fecha_tentativa_ti: "Fecha tentativa de TI",
	fecha_tentativa_producción: "Fecha tentativa de producción",
	fecha_inicio_desarrollo: "Inicio desarrollo",
	fecha_fin_desarrollo: "Fin desarrollo",
	fecha_fin_qa: "Fin QA",
	fecha_fin_uat: "Fin UAT",
	fecha_produccion: "Fecha de producción",
	flag_requiere_comunicacion: "¿Requiere comunicación?",
	responsable_comunicacion: "Responsable de comunicación",
	flag_comite: "¿Va a comité?",
	Comentario: "Comentario",
	flag_eliminado: "Eliminado",
};
export const lbl = (c: string) => LABELS[c as Col] ?? c;

export const WIDE = new Set<string>([
	"nombre_solicitud",
	"resumen_solicitud",
	"Comentario",
]);

export const FECHAS_COLS = COLS.filter((c) => c.startsWith("fecha"));

// Las columnas que dependen de un permiso: las fechas y Tareas. A quien no las
// tiene, el servidor se las manda vacías y la web no las muestra. Las demás las
// ven todos.
export const COLS_CON_PERMISO: readonly Col[] = [...FECHAS_COLS, "tareas"];
export const colOculta = (permitidas: readonly string[]) => (c: string) =>
	(COLS_CON_PERMISO as readonly string[]).includes(c) &&
	!permitidas.includes(c);

// Las que se ven al entrar (a pedido del dueño, 2026-12-28): hasta
// Estado, Tareas, que es el ícono junto al nombre, la fecha tentativa de TI y la
// de producción. Las demás empiezan ocultas y se activan en "Columnas visibles".
const VISIBLES_AL_INICIO: readonly Col[] = [
	"proyecto",
	"id_solicitud",
	"nombre_solicitud",
	"negocio",
	"dirigido",
	"usuario",
	"estado",
	"tareas",
	"fecha_tentativa_ti",
	"fecha_produccion",
];

// La columna Tareas no se dibuja en la tabla (a pedido del dueño, 2026-12-24):
// elegida en "Columnas visibles" (lo está por defecto), se ve como el ícono
// junto al nombre de la solicitud (`NombreConTareas` en Detalle.tsx), y en el
// Excel va como columna después del nombre (`colsDeExcel`). Estas son las columnas
// que sí se dibujan.
export const colsDeTabla = (cols: readonly Col[]): Col[] =>
	cols.filter((c) => c !== "tareas");

// Columnas de "Descargar Excel": las que se ven, y Tareas justo después del
// nombre, donde está su ícono. Sin el nombre a la vista tampoco hay ícono.
export function colsDeExcel(cols: readonly Col[]): Col[] {
	return colsDeTabla(cols).flatMap((c): Col[] =>
		c === "nombre_solicitud" && cols.includes("tareas") ? [c, "tareas"] : [c],
	);
}

// Valores de "tareas" en cada registro (los calcula el servidor con la hoja
// Tareas): son las opciones de la caja Tareas del panel, cada una con el ícono
// que va junto al nombre (`IconoTareas` en PanelFiltros.tsx).
export const TAREAS_VAL = {
	pend: "Con pendientes",
	ok: "Todas concluidas",
	sin: "Sin tareas",
} as const;

// Orden en que se muestran las columnas en Detalle y Constructor (y en su
// Excel): primero estas, después las demás en el orden de la hoja y al final el
// ID registro (SOLEQ_…), que es la clave interna de la hoja. No es el del original: lo pidió el dueño del
// dashboard (2026-12-24). COLS sigue en el orden de la hoja, que es el que usa
// la carga del Excel.
const PRIMERAS: Col[] = [
	"proyecto",
	"id_solicitud",
	"nombre_solicitud",
	"negocio",
	"dirigido",
	"usuario",
	"estado",
	"area",
	"resumen_solicitud",
	"tareas",
	"fecha_ultimo_ingreso",
	"fecha_tentativa_producción",
	"fecha_requerida",
	"fecha_tentativa_ti",
];
export const ORDEN_COLS: Col[] = [
	...PRIMERAS,
	...COLS.filter((c) => !PRIMERAS.includes(c) && c !== "id_solicitud_equipo"),
	"id_solicitud_equipo",
];

// Las columnas que puede ver alguien, en ORDEN_COLS. `permitidas`: las de
// COLS_CON_PERMISO que tiene.
export const colsPermitidas = (
	permitidas: readonly string[] = COLS_CON_PERMISO,
): Col[] => {
	const oculta = colOculta(permitidas);
	return ORDEN_COLS.filter((c) => !oculta(c));
};

// Las que se ven sin parámetro cols: las de VISIBLES_AL_INICIO.
export const colsPorDefecto = (permitidas?: readonly string[]): Col[] =>
	colsPermitidas(permitidas).filter((c) => VISIBLES_AL_INICIO.includes(c));

// Las que se ven en Reportes sin parámetro rcols: todas las permitidas menos el
// ID registro. No dependen de lo que esté oculto en Solicitudes, porque ahí se
// arman los reportes (a pedido del dueño, 2026-12-28).
export const colsDeReportes = (permitidas?: readonly string[]): Col[] =>
	colsPermitidas(permitidas).filter((c) => c !== "id_solicitud_equipo");

// Si esas columnas son justo las de por defecto (entonces no van en la URL).
export function sonPorDefecto(
	cols: readonly string[],
	permitidas?: readonly string[],
	porDefecto = colsPorDefecto,
): boolean {
	const d = porDefecto(permitidas);
	return cols.length === d.length && d.every((c) => cols.includes(c));
}

// Columnas visibles: las del parámetro (cols, o rcols en Reportes), en
// ORDEN_COLS; sin parámetro, las de por defecto de esa pestaña. Una fecha no permitida no se muestra aunque esté en cols.
export function columnasVisibles(
	cols: string[] | undefined,
	permitidas?: readonly string[],
	porDefecto = colsPorDefecto,
): Col[] {
	if (!cols?.length) return porDefecto(permitidas);
	const set = new Set(cols);
	const v = colsPermitidas(permitidas).filter((k) => set.has(k));
	// Con solo Tareas no habría ninguna columna que dibujar.
	return colsDeTabla(v).length ? v : porDefecto(permitidas);
}

export const EST_COLOR: Record<string, string> = {
	Producción: "#00a36c",
	"Pre-Producción": "#f2a600",
	"Sin estado": "#a9dcf5",
	Desestimado: "#b14ac9",
	"Atendido No Productivo": "#0071ce",
};

// Segmentaciones del panel de la derecha, en el orden del original.
export const SEGS = [
	["dirigido", "Equipo"],
	["negocio", "Negocio"],
	["proyecto", "Proyecto"],
	["estado", "Estado"],
	["tareas", "Tareas"],
	["usuario", "Usuario"],
] as const;
export const SEG_FLAGS = [
	["flag_requiere_comunicacion", "¿Requiere comunicación?"],
	["flag_comite", "¿Va a comité?"],
] as const;
export const SEG_FECHAS = [
	["fecha_produccion", "Fecha de producción", "Producción"],
	["fecha_tentativa_producción", "Fecha tentativa", "Tentativa"],
] as const;

// --- Filas -------------------------------------------------------------------

// Una fila de Reqs_instalados_V1 con los valores como texto, tal como se ven en
// la hoja (fechas dd/mm/aaaa, flags Si/No, "-" en las listas vacías). `fila` es
// la clave (id_solicitud_equipo) y `tareas` el resumen de sus tareas.
export type Fila = Record<Col, string> & { fila: string };

export type TareaVista = {
	id_tarea: string;
	tarea: string;
	id_solicitud_equipo: string;
	solicitud: string;
	nombre_solicitud: string;
	equipo: string;
	estado_tarea_solicitud: string;
	fecha_fin_tarea: string;
	Responsable: string;
	Comentarios: string;
	flag_eliminado: string;
	pend: boolean;
	aviso?: string;
	alerta?: boolean;
	iniciativa?: boolean;
};

export type InfoTareas = { n: number; pend: number; items: TareaVista[] };

// --- Filtros (parámetro colf) --------------------------------------------------

const condSchema = z.union([
	z.array(z.string()),
	z.object({
		op: z.string(),
		a: z.string().optional(),
		b: z.string().optional(),
		// Solo en un rango (between) de fecha tentativa: suma las atrasadas, las
		// anteriores al rango que aún no tienen fecha de producción.
		atrasadas: z.boolean().optional().catch(undefined),
		// Igual, pero suma las que no tienen fecha tentativa ni de producción.
		sinFechas: z.boolean().optional().catch(undefined),
	}),
]);
export type Cond = z.infer<typeof condSchema>;
export type Colf = Record<string, Cond>;

// Texto de la URL: el router lee los valores como JSON, así que un número
// escrito a mano (?q=35119, ?sol=35119) llega como número.
export const textoUrl = <T extends z.ZodType>(t: T) =>
	z.preprocess((v) => (typeof v === "number" ? String(v) : v), t);

// Solo columnas de la hoja: otra clave (constructor, toString…) leería una
// propiedad del objeto de la fila y no un valor, y rompería el filtro.
const esCol = (c: string): c is Col => (COLS as readonly string[]).includes(c);

// Página de la tabla (sin él, la primera).
export const pagSchema = z.number().int().min(1).optional().catch(undefined);

export const filtrosSchema = z.object({
	q: textoUrl(z.string()).default("").catch(""),
	colf: z
		.record(z.string(), condSchema)
		.transform((r) =>
			Object.fromEntries(Object.entries(r).filter(([c]) => esCol(c))),
		)
		.default({})
		.catch({}),
	fechaop: z.enum(["o", "y"]).default("o").catch("o"),
	// Un orden por Tareas (de un enlace o un reporte guardado de antes) se descarta:
	// la tabla no tiene esa columna, así que no habría cómo verlo ni quitarlo.
	ord: z
		.string()
		.transform((o) => (o.replace(/^-/, "") === "tareas" ? "" : o))
		.default("")
		.catch(""),
});
// Periodo de Solicitudes: la fecha que se mira y su rango. Sin a ni b ("Todo")
// son todos los registros que tienen esa fecha (a pedido del dueño, 2026-12-28).
// Aparte de colf porque siempre acota: no entra en el O / Y de las fechas del
// panel, que pueden ser las mismas.
export const COLS_PERIODO = [
	"fecha_ultimo_ingreso",
	"fecha_produccion",
	"fecha_tentativa_producción",
] as const satisfies readonly Col[];
const diaIso = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.optional()
	.catch(undefined);
export const perSchema = z
	.object({ c: z.enum(COLS_PERIODO), a: diaIso, b: diaIso })
	.optional()
	.catch(undefined);
export type Per = z.infer<typeof perSchema>;

export type Filtros = z.infer<typeof filtrosSchema> & { per?: Per };

// Sin los filtros y el orden sobre fechas que el usuario no puede ver (para que
// no sirvan para deducirlas). El servidor lo aplica siempre.
export function sinColsOcultas<F extends Pick<Filtros, "colf" | "ord" | "per">>(
	f: F,
	permitidas: readonly string[],
): F {
	const oculta = colOculta(permitidas);
	return {
		...f,
		colf: Object.fromEntries(
			Object.entries(f.colf)
				.filter(([c]) => !oculta(c))
				// Sin ver la fecha de producción no se sabe cuáles están atrasadas ni
				// cuáles no tienen ninguna fecha.
				.map(([c, v]) =>
					oculta("fecha_produccion") && Object.keys(sumaDe(c, v)).length
						? [c, { ...v, atrasadas: undefined, sinFechas: undefined }]
						: [c, v],
				),
		),
		ord: oculta(f.ord.replace(/^-/, "")) ? "" : f.ord,
		...(f.per && oculta(f.per.c) ? { per: undefined } : {}),
	};
}

export const esVacio = (v: unknown) => !v || /^-+$/.test(String(v).trim());
export const aIso = (v: string) => {
	const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v || "").trim());
	return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};
export const isoDMY = (v: string) => {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
	return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
};
const aNum = (v: string) => {
	const t = String(v || "")
		.trim()
		.replace(",", ".");
	return /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
};
const flagKey = (v: string) =>
	/^s[ií]$/i.test(v) ? "si" : /^no$/i.test(v) ? "no" : "vacio";

// Clave de un valor en una lista de valores (segmentación).
export const sKey = (col: string, raw: string) => {
	const v = (raw || "").trim();
	return col.startsWith("flag_") ? flagKey(v) : esVacio(v) ? "__vacio" : v;
};
export const sTxt = (col: string, k: string) =>
	k === "si" && col.startsWith("flag_")
		? "Sí"
		: k === "no" && col.startsWith("flag_")
			? "No"
			: k === "vacio" || k === "__vacio"
				? "Sin dato"
				: k;

// Lo que una condición de fecha tentativa suma a su rango: `atrasadas`,
// `sinFechas` o nada ({}).
export function sumaDe(
	col: string,
	cond: Cond | null | undefined,
): { atrasadas?: true; sinFechas?: true } {
	if (col !== "fecha_tentativa_producción" || !cond || Array.isArray(cond))
		return {};
	if (cond.op !== "between") return {};
	return {
		...(cond.atrasadas ? { atrasadas: true } : {}),
		...(cond.sinFechas ? { sinFechas: true } : {}),
	};
}

// Fuera del rango, pero sumada por la condición: todavía sin fecha de producción
// y con la tentativa anterior al rango (atrasadas) o vacía (sinFechas).
function esSumada(col: string, cond: Cond, r: Fila) {
	const { atrasadas, sinFechas } = sumaDe(col, cond);
	if (Array.isArray(cond) || !esVacio(r.fecha_produccion)) return false;
	const t = r.fecha_tentativa_producción;
	if (esVacio(t)) return !!sinFechas;
	const d = aIso(t);
	return !!atrasadas && !!d && !!cond.a && d < cond.a;
}

export function cumple(col: string, cond: Cond, raw: string) {
	const v = (raw || "").trim();
	if (Array.isArray(cond)) return !cond.length || cond.includes(sKey(col, v));
	const { op, a = "", b = "" } = cond;
	if (op === "contains" || op === "ncontains") {
		const has = v.toLowerCase().includes(a.toLowerCase());
		return op === "contains" ? has : !has;
	}
	if (col.startsWith("fecha")) {
		const d = aIso(v);
		if (op === "has") return !esVacio(v);
		if (op === "none") return esVacio(v);
		if (!d) return false;
		if (op === "eq") return d === a;
		if (op === "from") return d >= a;
		if (op === "to") return d <= a;
		if (op === "between") return d >= a && d <= b;
		return true;
	}
	const n = aNum(v);
	if (op === "has") return n != null;
	if (op === "none") return n == null;
	if (n == null) return false;
	const A = Number(a);
	const B = Number(b);
	if (op === "eq") return n === A;
	if (op === "ne") return n !== A;
	if (op === "gt") return n > A;
	if (op === "ge") return n >= A;
	if (op === "lt") return n < A;
	if (op === "le") return n <= A;
	if (op === "between") return n >= Math.min(A, B) && n <= Math.max(A, B);
	return true;
}

export const condActiva = (cond: Cond | undefined) =>
	Array.isArray(cond) ? cond.length > 0 : !!cond && typeof cond === "object";

export function condCompleta(cond: Cond | undefined) {
	if (Array.isArray(cond)) return cond.length > 0;
	if (!cond || typeof cond !== "object") return false;
	const { op, a, b } = cond;
	if (op === "has" || op === "none") return true;
	if (op === "contains" || op === "ncontains")
		return String(a || "").trim() !== "";
	if (op === "between") return !!a && !!b;
	return !!a;
}

// Filas que cumplen la búsqueda y las condiciones, salvo las de la columna
// `salvo` (la segmentación cuenta sus valores sin su propio filtro). Las
// condiciones de fecha se combinan con O salvo que fechaop sea "y".
export function filtrar(
	filas: Fila[],
	f: Pick<Filtros, "q" | "colf" | "fechaop" | "per">,
	salvo?: string,
) {
	const { per } = f;
	const q = f.q.toLowerCase().trim();
	const todas = Object.entries(f.colf).filter(
		([c, cond]) => condActiva(cond) && c !== salvo,
	);
	const fechas = todas.filter(([c]) => c.startsWith("fecha"));
	const otras = todas.filter(([c]) => !c.startsWith("fecha"));
	const y = f.fechaop === "y";
	const enFecha = (r: Fila, c: string, cond: Cond) =>
		cumple(c, cond, r[c as Col]) || esSumada(c, cond, r);
	return filas.filter((r) => {
		if (
			q &&
			![r.id_solicitud, r.nombre_solicitud, r.dirigido].some((v) =>
				(v || "").toLowerCase().includes(q),
			)
		)
			return false;
		if (per) {
			const d = aIso(r[per.c]);
			if (!d || (per.a && d < per.a) || (per.b && d > per.b)) return false;
		}
		if (!otras.every(([c, cond]) => cumple(c, cond, r[c as Col]))) return false;
		if (!fechas.length) return true;
		return y
			? fechas.every(([c, cond]) => enFecha(r, c, cond))
			: fechas.some(([c, cond]) => enFecha(r, c, cond));
	});
}

// Orden por columna: "campo" = A→Z, "-campo" = Z→A. Fechas dd/mm/aaaa por día,
// números como números, vacíos y "-" siempre al final.
export function ordenar<T extends Record<string, string>>(
	rows: T[],
	ord: string,
) {
	if (!ord) return rows;
	const desc = ord[0] === "-";
	const k = desc ? ord.slice(1) : ord;
	const col = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
	const clave = (v: string | undefined): [number, number | string] | null => {
		const t = String(v ?? "").trim();
		if (!t || /^-+$/.test(t)) return null;
		const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
		if (m) return [0, +(m[3] + m[2].padStart(2, "0") + m[1].padStart(2, "0"))];
		const n = t.replace(",", ".");
		if (/^-?\d+(\.\d+)?$/.test(n)) return [1, +n];
		return [2, t];
	};
	return rows
		.map((r, i) => ({ r, i, c: clave(r[k]) }))
		.sort((a, b) => {
			if (!a.c || !b.c) return !a.c && !b.c ? a.i - b.i : a.c ? -1 : 1;
			let d = a.c[0] - b.c[0];
			if (!d)
				d =
					a.c[0] === 2
						? col.compare(String(a.c[1]), String(b.c[1]))
						: Number(a.c[1]) - Number(b.c[1]);
			return (desc ? -d : d) || a.i - b.i;
		})
		.map((x) => x.r);
}

export const sigOrden = (actual: string, k: string) =>
	actual === k ? `-${k}` : actual === `-${k}` ? "" : k;

const NOMBRE_FLAG: Record<string, string> = {
	si: "Sí",
	no: "No",
	vacio: "Sin dato",
};
const OPS: Record<string, Record<string, string>> = {
	date: {
		in: "Elegir fechas",
		between: "Entre",
		from: "Desde",
		to: "Hasta",
		eq: "Es igual a",
		has: "Con fecha",
		none: "Sin fecha",
	},
	num: {
		in: "Elegir valores",
		eq: "Es igual a",
		ne: "No es igual a",
		gt: "Mayor que",
		ge: "Mayor o igual que",
		lt: "Menor que",
		le: "Menor o igual que",
		between: "Entre",
		has: "Con valor",
		none: "Sin valor",
	},
	text: {
		in: "Elegir valores",
		contains: "Contiene",
		ncontains: "No contiene",
	},
};
const tipoDe = (c: string) =>
	c.startsWith("fecha") ? "date" : c === "id_solicitud" ? "num" : "text";
const valorTxt = (c: string, v: string) =>
	v === "__vacio"
		? "Sin dato"
		: c.startsWith("flag_")
			? (NOMBRE_FLAG[v] ?? v)
			: v;

export function condTxt(c: string, cond: Cond) {
	if (Array.isArray(cond)) {
		const n = cond.map((v) => valorTxt(c, v));
		return n.length > 3
			? `${n.slice(0, 2).join(", ")} y ${n.length - 2} más`
			: n.join(", ");
	}
	const t = tipoDe(c);
	const { op, a = "", b = "" } = cond;
	const f = t === "date" ? isoDMY : (x: string) => x;
	const name = (OPS[t]?.[op] ?? op).toLowerCase();
	if (op === "has" || op === "none") return name;
	if (op === "between") {
		const s = sumaDe(c, cond);
		return `entre ${f(a)} y ${f(b)}${s.atrasadas ? ", o anterior sin fecha de producción" : ""}${s.sinFechas ? ", o sin ninguna de las dos fechas" : ""}`;
	}
	if (op === "contains" || op === "ncontains") return `${name} “${a}”`;
	return `${name} ${f(a)}`;
}

export function ordenTxt(ord: string, lblf: (k: string) => string = lbl) {
	if (!ord) return "";
	const d = ord[0] === "-";
	const k = d ? ord.slice(1) : ord;
	return `orden: ${lblf(k)} ${k.startsWith("fecha") ? (d ? "más reciente primero" : "más antigua primero") : d ? "Z → A" : "A → Z"}`;
}

// Filtros aplicados en palabras, para el conteo de la tabla.
export function filtroTexto(f: Filtros) {
	const parts: string[] = [];
	if (f.q) parts.push(`búsqueda "${f.q}"`);
	const completas = Object.entries(f.colf).filter(([, v]) => condCompleta(v));
	for (const [c, v] of completas) parts.push(`${lbl(c)}: ${condTxt(c, v)}`);
	if (completas.filter(([c]) => c.startsWith("fecha")).length > 1)
		parts.push(
			f.fechaop === "y" ? "fechas: cumple todas" : "fechas: cumple cualquiera",
		);
	if (f.per) {
		const { c, a, b } = f.per;
		parts.push(
			`periodo: ${lbl(c)}${a ? ` desde ${isoDMY(a)}` : ""}${b ? ` hasta ${isoDMY(b)}` : ""}${a || b ? "" : ", todas"}`,
		);
	}
	if (f.ord) parts.push(ordenTxt(f.ord));
	return parts;
}

export const nFiltros = (f: Pick<Filtros, "q" | "colf" | "per">) =>
	Object.values(f.colf).filter(condCompleta).length +
	(f.q.trim() ? 1 : 0) +
	(f.per ? 1 : 0);

// Atajos de fechas del panel, calculados con la fecha de hoy.
export function atajos(hoy = new Date()): [string, string, string][] {
	const y = hoy.getFullYear();
	const m = hoy.getMonth();
	const f = (d: Date) =>
		`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	const hace30 = new Date(hoy);
	hace30.setDate(hoy.getDate() - 29);
	return [
		["Este mes", f(new Date(y, m, 1)), f(new Date(y, m + 1, 0))],
		["Mes anterior", f(new Date(y, m - 1, 1)), f(new Date(y, m, 0))],
		["Últimos 30 días", f(hace30), f(hoy)],
		["Este año", `${y}-01-01`, `${y}-12-31`],
		["Año anterior", `${y - 1}-01-01`, `${y - 1}-12-31`],
	];
}

// --- Fechas de los reportes predeterminados -------------------------------------
// A pedido del dueño (2026-12-28), se abren con la fecha de producción del mes
// actual O la fecha tentativa del mes actual y el siguiente.

// "aaaa-mm" de hoy en Perú (el servidor corre en UTC).
const mesDeHoy = (hoy: Date) =>
	new Intl.DateTimeFormat("en-CA", {
		timeZone: "America/Lima",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	})
		.format(hoy)
		.slice(0, 7);

// Atajos del Periodo de Solicitudes: [texto, desde, hasta]. "Últimos 2 meses"
// son el mes pasado y el actual, completos.
export function periodosRapidos(hoy = new Date()): [string, string, string][] {
	const [y, m] = mesDeHoy(hoy).split("-").map(Number);
	const dia = (mes: number, d: number) =>
		new Date(Date.UTC(y, mes, d)).toISOString().slice(0, 10);
	return [
		["Todo", "", ""],
		["Este mes", dia(m - 1, 1), dia(m, 0)],
		["Últimos 2 meses", dia(m - 2, 1), dia(m, 0)],
		["Este año", `${y}-01-01`, `${y}-12-31`],
		["Año anterior", `${y - 1}-01-01`, `${y - 1}-12-31`],
	];
}

function fechasDelMes(mes: string): Colf {
	const [y, m] = mes.split("-").map(Number);
	// Día 0 = el último del mes anterior al indicado (m va de 1 a 12).
	const fin = (n: number) =>
		new Date(Date.UTC(y, m + n, 0)).toISOString().slice(0, 10);
	return {
		fecha_produccion: { op: "between", a: `${mes}-01`, b: fin(0) },
		fecha_tentativa_producción: { op: "between", a: `${mes}-01`, b: fin(1) },
	};
}
export const fechasPredeterminadas = (hoy = new Date()) =>
	fechasDelMes(mesDeHoy(hoy));

export const esPredeterminado = (rep: unknown) =>
	!String(rep ?? "").startsWith("g:");

// colf sin las fechas que puso un reporte predeterminado (de este mes o de otro:
// un enlace guardado). Si las cambiaron a mano, son del usuario y se quedan.
function sinFechasPredeterminadas(colf: Colf): Colf {
	const p = colf.fecha_produccion;
	if (!p || Array.isArray(p) || !/^\d{4}-\d{2}-01$/.test(p.a ?? ""))
		return colf;
	const regla = Object.entries(fechasDelMes((p.a as string).slice(0, 7)));
	const igual = regla.every(([c, r]) => {
		const x = colf[c];
		if (!x || Array.isArray(x) || Array.isArray(r)) return false;
		return x.op === r.op && x.a === r.a && x.b === r.b;
	});
	if (!igual) return colf;
	return Object.fromEntries(
		Object.entries(colf).filter(([c]) => !regla.some(([k]) => k === c)),
	);
}

// Lo que un predeterminado filtra además de las fechas.
const FILTRO_PROPIO: Record<string, Colf> = {
	pendientes: { tareas: [TAREAS_VAL.pend] },
	// Los nombres, tal cual en la hoja Glosario.
	priorizados: {
		estado: ["Priorizado", "Desarrollo", "Pruebas QA", "Pruebas UAT"],
	},
};
const filtroPropio = (rep: unknown): Colf =>
	typeof rep === "string" && Object.hasOwn(FILTRO_PROPIO, rep)
		? FILTRO_PROPIO[rep]
		: {};
// Las fechas de este mes según el reporte: el de tareas pendientes y el de
// priorizados suman las solicitudes atrasadas y las que aún no tienen fecha (a
// pedido del dueño, 2026-12-28; las sin fecha en tareas pendientes, 2026-12-30).
const SUMA_FECHAS: Record<string, { atrasadas?: true; sinFechas?: true }> = {
	pendientes: { atrasadas: true, sinFechas: true },
	priorizados: { atrasadas: true, sinFechas: true },
};
function fechasDe(rep: unknown, hoy: Date): Colf {
	const f = fechasPredeterminadas(hoy);
	if (typeof rep !== "string" || !Object.hasOwn(SUMA_FECHAS, rep)) return f;
	return {
		...f,
		fecha_tentativa_producción: {
			...(f.fecha_tentativa_producción as Exclude<Cond, string[]>),
			...SUMA_FECHAS[rep],
		},
	};
}
export const filtrosPredeterminados = (
	rep: string,
	hoy = new Date(),
): Colf => ({
	...filtroPropio(rep),
	...fechasDe(rep, hoy),
});

const mismoColf = (a: Colf, b: Colf) =>
	Object.keys(a).length === Object.keys(b).length &&
	Object.keys(a).every((c) => JSON.stringify(a[c]) === JSON.stringify(b[c]));

// Al entrar a Reportes con un predeterminado: colf con su filtro propio y las
// fechas de este mes (salvo que ya traiga otras fechas), o null si no hay nada
// que cambiar.
export function colfAlEntrar(
	colf: Colf,
	rep: string | undefined,
	hoy = new Date(),
): Colf | null {
	if (!esPredeterminado(rep)) return null;
	const resto = sinFechasPredeterminadas(colf);
	const otras = Object.keys(resto).some((c) => c.startsWith("fecha"));
	const nuevo = {
		...resto,
		...filtroPropio(rep),
		...(otras ? {} : fechasDe(rep, hoy)),
	};
	return mismoColf(colf, nuevo) ? null : nuevo;
}

// Al salir de Reportes, esos filtros no pasan a los de otras pestañas.
export function alSalirDeReportes(
	prev: Record<string, unknown>,
): Record<string, unknown> {
	if (!prev.colf || !esPredeterminado(prev.rep)) return prev;
	const propio = filtroPropio(prev.rep);
	return {
		...prev,
		colf: Object.fromEntries(
			Object.entries(sinFechasPredeterminadas(prev.colf as Colf)).filter(
				([c, v]) => JSON.stringify(v) !== JSON.stringify(propio[c]),
			),
		),
	};
}

// --- Formatos (d3.format(",") y d3.format(".1%") del original) ----------------

const enteros = new Intl.NumberFormat("en-US");
export const fmt = (n: number) => enteros.format(n);
export const colorEstado = (e: string) => EST_COLOR[e] ?? "#9aa6b2";
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// --- Pestaña "Tareas Solicitudes" -----------------------------------------------
// Todas las filas de la hoja Tareas, tengan o no registro: una tarea sin
// id_solicitud_equipo es una iniciativa o un tema nuevo, y sin solicitud cuenta
// como "Tareas sin SOL". Tiene sus propios filtros; los de solicitudes no se
// aplican aquí.

export const TS_COLS = [
	"id_tarea",
	"tarea",
	"id_solicitud_equipo",
	"solicitud",
	"nombre_solicitud",
	"equipo",
	"estado_tarea_solicitud",
	"fecha_fin_tarea",
	"Responsable",
	"Comentarios",
	"flag_eliminado",
] as const;
export type TsCol = (typeof TS_COLS)[number];
export type FilaTarea = Record<TsCol, string> & { fila: string };

export const TS_LBL: Record<TsCol, string> = {
	id_tarea: "ID tarea",
	id_solicitud_equipo: "ID registro",
	solicitud: "Solicitud",
	nombre_solicitud: "Nombre de la solicitud",
	tarea: "Tarea",
	equipo: "Equipo",
	estado_tarea_solicitud: "Estado",
	fecha_fin_tarea: "Fecha fin",
	Responsable: "Responsable",
	Comentarios: "Comentarios",
	flag_eliminado: "Eliminado",
};

// Columnas de las tareas al abrir una solicitud, en el orden en que se ven
// ("Columnas visibles" de la pestaña Tareas, a pedido del dueño, 2026-12-30). La
// solicitud y su nombre no están: son la fila que se abre. Los ID van primero: al
// final quedaban tapados por el menú que los activa.
export const COLS_TAREA = [
	"id_tarea",
	"id_solicitud_equipo",
	"tarea",
	"equipo",
	"Responsable",
	"estado_tarea_solicitud",
	"fecha_fin_tarea",
	"Comentarios",
	"flag_eliminado",
] as const satisfies readonly TsCol[];
export type ColTarea = (typeof COLS_TAREA)[number];
// Las que se ven al entrar: las que pidió el dueño, sin los ID.
export const COLS_TAREA_INICIO: ColTarea[] = [
	"tarea",
	"Responsable",
	"estado_tarea_solicitud",
	"fecha_fin_tarea",
	"Comentarios",
];
// Las del parámetro tcols; sin él, o sin ninguna válida, las del inicio.
export function colsDeTarea(tcols?: readonly string[]): ColTarea[] {
	const v = COLS_TAREA.filter((c) => tcols?.includes(c));
	return v.length ? v : COLS_TAREA_INICIO;
}

export const tsPend = (r: Pick<FilaTarea, "estado_tarea_solicitud">) =>
	!/conclu/i.test(r.estado_tarea_solicitud || "");
export const tsElim = (r: Pick<FilaTarea, "flag_eliminado">) =>
	/^s[ií]$/i.test(r.flag_eliminado || "");

// Sin un orden elegido, las pendientes van primero (a pedido del dueño,
// 2026-12-28) y dentro de cada grupo se conserva el orden en que llegan.
export function ordenarTareas(rows: FilaTarea[], ord: string) {
	if (ord) return ordenar(rows, ord);
	const pend = (r: FilaTarea) => tsPend(r) && !tsElim(r);
	return [...rows.filter(pend), ...rows.filter((r) => !pend(r))];
}

export const TS_VISTAS = [
	["todas", "Todas", () => true],
	["con", "Con SOL", (r: FilaTarea) => !esVacio(r.solicitud)],
	["sin", "Tareas sin SOL", (r: FilaTarea) => esVacio(r.solicitud)],
	["pend", "Pendientes", (r: FilaTarea) => tsPend(r) && !tsElim(r)],
	["conc", "Concluidas", (r: FilaTarea) => !tsPend(r) && !tsElim(r)],
] as const;
export type TsVista = (typeof TS_VISTAS)[number][0];

// Se pueden marcar varias vistas (a pedido del dueño, 2026-12-30) y se suman: sale
// lo que cumple cualquiera. En la URL van unidas con un guion: tv=sin-pend.
// "Todas" va sola, y es lo que queda sin ninguna marcada.
export function vistasDe(tv: string): TsVista[] {
	const partes = tv.split("-");
	const v = TS_VISTAS.map(([k]) => k).filter((k) => partes.includes(k));
	return !v.length || v.includes("todas") ? ["todas"] : v;
}
export function alternarVista(tv: string, k: TsVista): string {
	if (k === "todas") return k;
	const v = vistasDe(tv).filter((x) => x !== "todas");
	const nuevas = v.includes(k) ? v.filter((x) => x !== k) : [...v, k];
	return vistasDe(nuevas.join("-")).join("-");
}

export const TS_SEGS = [
	["equipo", "Equipo", "Sin equipo"],
	["estado_tarea_solicitud", "Estado", "Sin estado"],
	["Responsable", "Responsable", "Sin responsable"],
] as const;

const iso = z
	.string()
	.regex(/^(\d{4}-\d{2}-\d{2})?$/)
	.default("")
	.catch("");
export const tareasSchema = z.object({
	// Se abre en Pendientes (a pedido del dueño, 2026-12-28).
	tv: z
		.string()
		.regex(/^(todas|con|sin|pend|conc)(-(con|sin|pend|conc))*$/)
		.default("pend")
		.catch("pend"),
	tq: textoUrl(z.string().max(200)).default("").catch(""),
	tf: z.record(z.string(), z.array(z.string())).default({}).catch({}),
	tfa: iso,
	tfb: iso,
	tsin: z.boolean().default(false).catch(false),
	tord: z.string().max(100).default("").catch(""),
});
export type FiltrosTareas = z.infer<typeof tareasSchema>;
export const tareasPorDefecto: FiltrosTareas = {
	tv: "pend",
	tq: "",
	tf: {},
	tfa: "",
	tfb: "",
	tsin: false,
	tord: "",
};

export const tsKey = (r: FilaTarea, c: TsCol) =>
	esVacio(r[c]) ? "__vacio" : String(r[c]).trim();

// Filtra las tareas: vista, búsqueda en cualquier columna, segmentación y fecha
// fin. "salvo" deja fuera un filtro, para contar los valores de su caja.
export function filtrarTareas(
	rows: FilaTarea[],
	f: FiltrosTareas,
	salvo?: string,
) {
	const claves = vistasDe(f.tv);
	const vistas = TS_VISTAS.filter(([k]) => claves.includes(k));
	const q = f.tq.trim().toLowerCase();
	return rows.filter((r) => {
		if (!vistas.some(([, , cumpleVista]) => cumpleVista(r))) return false;
		if (
			q &&
			!TS_COLS.some((k) =>
				String(r[k] || "")
					.toLowerCase()
					.includes(q),
			)
		)
			return false;
		for (const [c] of TS_SEGS) {
			const sel = f.tf[c] ?? [];
			if (c !== salvo && sel.length && !sel.includes(tsKey(r, c))) return false;
		}
		if (salvo === "fecha") return true;
		if (f.tsin) return esVacio(r.fecha_fin_tarea);
		if (!f.tfa && !f.tfb) return true;
		const d = aIso(r.fecha_fin_tarea);
		if (!d) return false;
		return (!f.tfa || d >= f.tfa) && (!f.tfb || d <= f.tfb);
	});
}

export const nFiltrosTareas = (f: FiltrosTareas) =>
	TS_SEGS.filter(([c]) => f.tf[c]?.length).length +
	(f.tsin || f.tfa || f.tfb ? 1 : 0);

// Pestaña Tareas (a pedido del dueño, 2026-12-28): una fila por solicitud, y al
// abrirla todas sus tareas. Las que no tienen solicitud se juntan por su nombre.
export type GrupoTareas = {
	clave: string;
	// Vacía en los temas sin solicitud.
	solicitud: string;
	nombre: string;
	// Pendientes sin contar las eliminadas; una tarea sin estado es pendiente.
	pend: number;
	tareas: FilaTarea[];
};
const claveGrupo = (r: FilaTarea) =>
	esVacio(r.solicitud)
		? `n:${esVacio(r.nombre_solicitud) ? "" : r.nombre_solicitud.trim().toLowerCase()}`
		: `s:${r.solicitud.trim()}`;

// "vista" son las tareas que cumplen todos los filtros: deciden qué grupos salen
// y en qué orden. Dentro van todas las del grupo que cumplen el panel, también
// las concluidas: la vista (Pendientes…) y la búsqueda solo eligen el grupo.
export function agruparTareas(
	rows: FilaTarea[],
	vista: FilaTarea[],
	f: FiltrosTareas,
): GrupoTareas[] {
	const grupos = new Map<string, GrupoTareas>();
	for (const r of vista) {
		const clave = claveGrupo(r);
		if (!grupos.has(clave))
			grupos.set(clave, {
				clave,
				solicitud: esVacio(r.solicitud) ? "" : r.solicitud.trim(),
				nombre: "",
				pend: 0,
				tareas: [],
			});
	}
	const delPanel = filtrarTareas(rows, { ...f, tv: "todas", tq: "" });
	for (const r of ordenarTareas(delPanel, "")) {
		const g = grupos.get(claveGrupo(r));
		if (!g) continue;
		if (!g.nombre && !esVacio(r.nombre_solicitud))
			g.nombre = r.nombre_solicitud;
		if (tsPend(r) && !tsElim(r)) g.pend++;
		g.tareas.push(r);
	}
	return [...grupos.values()];
}
export const nGrupos = (rows: FilaTarea[]) =>
	new Set(rows.map(claveGrupo)).size;

// Filtros de la pestaña Tareas en texto (para el Excel), como bpTareasExport.
export function filtroTextoTareas(f: FiltrosTareas) {
	const out: string[] = [];
	const claves = vistasDe(f.tv);
	const v = TS_VISTAS.filter(([k]) => k !== "todas" && claves.includes(k));
	if (v.length) out.push(`Vista: ${v.map(([, t]) => t).join(" o ")}`);
	if (f.tq.trim()) out.push(`búsqueda "${f.tq.trim()}"`);
	for (const [c, n, vac] of TS_SEGS) {
		const sel = f.tf[c] ?? [];
		if (sel.length)
			out.push(
				`${n}: ${sel.map((k) => (k === "__vacio" ? vac : k)).join(", ")}`,
			);
	}
	if (f.tsin) out.push("Fecha fin: sin fecha");
	else if (f.tfa || f.tfb)
		out.push(
			`Fecha fin: ${f.tfa ? isoDMY(f.tfa) : "…"} a ${f.tfb ? isoDMY(f.tfb) : "…"}`,
		);
	if (f.tord) out.push(ordenTxt(f.tord, (k) => TS_LBL[k as TsCol] ?? k));
	return out;
}

// Datos de la solicitud que pueden repetirse en todos sus registros: si son
// iguales se muestran una vez arriba; si cambian, en cada equipo.
export const FICHA_COMUNES = [
	"nombre_solicitud",
	"usuario",
	"area",
	"negocio",
	"proyecto",
	"resumen_solicitud",
] as const satisfies readonly Col[];
