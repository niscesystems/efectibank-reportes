// Pestaña "Constructor de Reportes" (port de reportes.js de la web original):
// selector de reporte (predeterminados y Mis reportes), "+ Crear reporte" y la
// tabla. Los reportes guardados quedan en este navegador (localStorage), como en
// el original. El armado de consultas Y/O/Y NO del original está oculto allí,
// así que no se porta.

import { Fragment, useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
	COLS,
	type Col,
	colOculta,
	colsDeReportes,
	colsDeTabla,
	colsPermitidas,
	columnasVisibles,
	esVacio,
	type Filtros,
	filtrosPredeterminados,
	filtrosSchema,
	filtroTexto,
	fmt,
	lbl,
	sigOrden,
	sinColsOcultas,
	sonPorDefecto,
	WIDE,
} from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import {
	type Reporte as ClaveReporte,
	PERMISO_REPORTE,
	REPORTES,
} from "#/lib/cuenta";
import type { Detalle, FilaDetalle } from "#/server/balas";
import { BarraH } from "./BarraH";
import type { Busqueda } from "./busqueda";
import { useColumnas, usePuede, useUsuario } from "./Cuenta";
import {
	Columnas,
	conTareas,
	Encabezado,
	NombreConTareas,
	SubfilaTareas,
	useAbiertas,
} from "./Detalle";
import { EstadoConInfo } from "./EstadoConInfo";
import { EnlaceSol } from "./Ficha";
import { Paginador, textoConteo } from "./Paginador";

// --- Reportes predeterminados (no se editan ni se borran) -------------------------

type Predef = {
	t: string;
	// No se ve: queda para lectores de pantalla y Claude en Chrome (a pedido del
	// dueño: Reportes Producción el 2026-12-24 y todos el 2026-12-30).
	d: string;
	// Columnas que empiezan ocultas en este reporte; se pueden activar en
	// "Columnas visibles".
	ocultas?: readonly Col[];
	// Muestra bajo cada fila sus tareas pendientes, ya desplegadas, y no las
	// concluidas.
	pendientes?: boolean;
	heads: Partial<Record<Col, string>>;
};

const OCULTAS_INICIATIVAS: readonly Col[] = [
	"resumen_solicitud",
	"fecha_ultimo_ingreso",
	"fecha_requerida",
	"fecha_tentativa_ti",
	"fecha_inicio_desarrollo",
	"fecha_fin_desarrollo",
	"fecha_fin_qa",
	"fecha_fin_uat",
	"flag_requiere_comunicacion",
	"responsable_comunicacion",
	"flag_comite",
	"Comentario",
	"flag_eliminado",
];
const HEADS_INICIATIVAS: Predef["heads"] = {
	id_solicitud: "Solicitud",
	nombre_solicitud: "Nombre de la solicitud",
	dirigido: "Equipo",
	usuario: "Usuario",
	estado: "Estado",
	fecha_produccion: "Fecha de producción",
	fecha_tentativa_producción: "Fecha tentativa de producción",
};

// Las únicas con que abre Requerimientos priorizados (lista del dueño).
const COLS_PRIORIZADOS: readonly Col[] = [
	"proyecto",
	"id_solicitud",
	"nombre_solicitud",
	"negocio",
	"dirigido",
	"usuario",
	"estado",
	"area",
	"tareas",
	"fecha_tentativa_producción",
	"fecha_inicio_desarrollo",
	"fecha_fin_desarrollo",
	"fecha_fin_qa",
	"fecha_fin_uat",
];

const PREDEF: Record<ClaveReporte, Predef> = {
	produccion: {
		t: "Reportes Producción",
		d: "Solicitudes con fecha de producción (columna S) en el mes actual o fecha tentativa de producción (columna L) en el mes actual o el siguiente, salvo que cambies las fechas en el panel de filtros. Se muestran con las columnas elegidas en Columnas visibles.",
		// A pedido del dueño (2026-12-28).
		ocultas: [
			"resumen_solicitud",
			"fecha_ultimo_ingreso",
			"fecha_requerida",
			"fecha_tentativa_ti",
			"fecha_inicio_desarrollo",
			"fecha_fin_desarrollo",
			"fecha_fin_qa",
			"fecha_fin_uat",
			"flag_comite",
		],
		heads: {
			id_solicitud: "Solicitud",
			nombre_solicitud: "Nombre de la solicitud",
			area: "Área",
			negocio: "Negocio",
			usuario: "Usuario",
			estado: "Estado",
			fecha_tentativa_producción: "Fecha tentativa de producción",
			fecha_produccion: "Fecha de producción",
			flag_requiere_comunicacion: "flag_requiere_comunicacion",
			responsable_comunicacion: "responsable_comunicacion",
		},
	},
	iniciativas: {
		t: "Reporte iniciativas",
		d: "Al abrirlo muestra las solicitudes con fecha de producción del mes actual o fecha tentativa del mes actual o el siguiente; puedes cambiar las fechas en el panel de filtros.",
		// A pedido del dueño (2026-12-28).
		ocultas: OCULTAS_INICIATIVAS,
		heads: HEADS_INICIATIVAS,
	},
	// A pedido del dueño (2026-12-28).
	pendientes: {
		t: "Reporte tareas pendientes",
		d: "Al abrirlo muestra las solicitudes con tareas pendientes, y esas tareas debajo, que tienen fecha de producción del mes actual, fecha tentativa del mes actual o el siguiente, están atrasadas (fecha tentativa anterior y sin fecha de producción) o no tienen ninguna de las dos fechas; puedes cambiar las fechas en el panel de filtros.",
		pendientes: true,
		ocultas: OCULTAS_INICIATIVAS,
		heads: HEADS_INICIATIVAS,
	},
	// A pedido del dueño (2026-12-28).
	priorizados: {
		t: "Requerimientos priorizados",
		d: "Al abrirlo muestra las solicitudes en estado Priorizado, Desarrollo, Pruebas QA o Pruebas UAT con fecha de producción del mes actual, fecha tentativa del mes actual o el siguiente, atrasadas (fecha tentativa anterior y sin fecha de producción) o sin ninguna de las dos fechas; puedes cambiar los filtros en el panel.",
		ocultas: COLS.filter((c) => !COLS_PRIORIZADOS.includes(c)),
		heads: HEADS_INICIATIVAS,
	},
};
const esPredef = (k: string): k is keyof typeof PREDEF =>
	Object.hasOwn(PREDEF, k);
// Columnas con que abre un reporte sin parámetro rcols: las de Reportes menos
// las que ese predeterminado oculta.
const colsDeInicio = (key: string) => (permitidas?: readonly string[]) => {
	const ocultas = esPredef(key) ? PREDEF[key].ocultas : undefined;
	return colsDeReportes(permitidas).filter((c) => !ocultas?.includes(c));
};
// Lo que cambia en la URL al abrir un predeterminado: solo sus filtros, con las
// fechas del mes en que se abre, y sus columnas (no las elegidas en otro reporte).
const abrirPredef = (rep: string): Partial<Busqueda> => ({
	rep,
	rcols: undefined,
	q: "",
	ord: "",
	fechaop: "o",
	colf: filtrosPredeterminados(rep),
});
const COLS_INICIO: Col[] = ["id_solicitud", "nombre_solicitud", "estado"];

// --- Reportes guardados en este navegador -----------------------------------------

const CLAVE = "bp-reportes";
const filtrosGuardados = filtrosSchema.pick({
	q: true,
	colf: true,
	fechaop: true,
	ord: true,
});
type FiltrosGuardados = z.infer<typeof filtrosGuardados>;
const guardadoSchema = z.object({
	id: z.string().min(1),
	nombre: z.string().min(1),
	creado: z.string().catch(""),
	base: z.string().catch(""),
	cols: z.array(z.string()).catch([]),
	filtros: filtrosGuardados.catch({ q: "", colf: {}, fechaop: "o", ord: "" }),
});
type Guardado = z.infer<typeof guardadoSchema>;

// En la vista previa no se ven ni se tocan los de este navegador, que son de quien
// mira: empieza sin ninguno y lo que se guarde se pierde al salir.
let deVista: Guardado[] = [];

function leerGuardados(vista = false): Guardado[] {
	if (vista) return deVista;
	let crudo: unknown = [];
	try {
		crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
	} catch {
		crudo = [];
	}
	if (!Array.isArray(crudo)) return [];
	return crudo
		.map((r) => guardadoSchema.safeParse(r))
		.flatMap((r) => (r.success ? [r.data] : []))
		.map((g) => ({
			...g,
			cols: g.cols.filter((c) => (COLS as readonly string[]).includes(c)),
		}))
		.sort((a, b) => b.creado.localeCompare(a.creado));
}

// null mientras no se lee el navegador (en el servidor y al hidratar).
export function useGuardados() {
	const vista = useUsuario().vista;
	const [lista, setLista] = useState<Guardado[] | null>(null);
	useEffect(() => {
		setLista(leerGuardados(vista));
		const alCambiar = (ev: StorageEvent) => {
			if (ev.key === CLAVE) setLista(leerGuardados(vista));
		};
		window.addEventListener("storage", alCambiar);
		return () => window.removeEventListener("storage", alCambiar);
	}, [vista]);
	const escribir = (cambio: (l: Guardado[]) => Guardado[]) => {
		const nueva = cambio(leerGuardados(vista));
		if (vista) deVista = nueva;
		else localStorage.setItem(CLAVE, JSON.stringify(nueva));
		setLista(leerGuardados(vista));
	};
	return { lista, escribir };
}

// --- Reporte en pantalla ------------------------------------------------------------

type Reporte =
	| {
			tipo: "predef";
			key: keyof typeof PREDEF;
			t: string;
			d: string;
			pendientes?: boolean;
	  }
	| { tipo: "guardado"; key: string; t: string; d: string; row: Guardado }
	| { tipo: "falta"; key: string; t: string; d: string };

const fechaCorta = (iso: string) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("es-PE", {
				day: "numeric",
				month: "short",
				year: "numeric",
			});
};
const nombreSugerido = (t: string) =>
	`${t} (${new Date().toLocaleDateString("es-PE", { day: "numeric", month: "short" })})`;

function reporteDe(rep: string | undefined, lista: Guardado[] | null): Reporte {
	const k = !rep || rep === "pases" || rep === "nuevo" ? "produccion" : rep;
	if (esPredef(k)) return { tipo: "predef", key: k, ...PREDEF[k] };
	if (k.startsWith("g:")) {
		const g = lista?.find((x) => x.id === k.slice(2));
		if (g)
			return {
				tipo: "guardado",
				key: k,
				t: g.nombre,
				d: `Reporte guardado el ${fechaCorta(g.creado)}. Se abre con los filtros con los que lo guardaste; puedes ajustarlos en el panel de filtros.`,
				row: g,
			};
		return lista
			? {
					tipo: "falta",
					key: k,
					t: "Reporte no encontrado",
					d: "Este reporte ya no existe. Elige otro de la lista.",
				}
			: { tipo: "falta", key: k, t: "Cargando reporte…", d: "" };
	}
	return { tipo: "predef", key: "produccion", ...PREDEF.produccion };
}

const filtrosActuales = (f: Filtros): FiltrosGuardados => ({
	q: f.q,
	colf: f.colf,
	fechaop: f.fechaop,
	ord: f.ord,
});
const mismoFiltro = (a: FiltrosGuardados, b: FiltrosGuardados) =>
	JSON.stringify([a.q, a.colf, a.fechaop, a.ord]) ===
	JSON.stringify([b.q, b.colf, b.fechaop, b.ord]);

// Condiciones (y orden) de un reporte guardado sobre fechas que este rol no ve:
// no se aplican aquí, pero son del reporte (otro rol que use este navegador sí
// las tiene).
const tieneOcultas = (g: Guardado, permitidas: readonly string[]) =>
	Object.keys(g.filtros.colf).some(colOculta(permitidas)) ||
	colOculta(permitidas)(g.filtros.ord.replace(/^-/, ""));

// Al guardar sobre un reporte (o copiarlo), los filtros nuevos conservan esas
// condiciones: quien guarda no las ve ni las puede cambiar.
function conOcultasDe(
	nuevos: FiltrosGuardados,
	antes: FiltrosGuardados,
	permitidas: readonly string[],
): FiltrosGuardados {
	const oculta = colOculta(permitidas);
	return {
		...nuevos,
		colf: {
			...nuevos.colf,
			...Object.fromEntries(
				Object.entries(antes.colf).filter(([c]) => oculta(c)),
			),
		},
		ord: nuevos.ord || (oculta(antes.ord.replace(/^-/, "")) ? antes.ord : ""),
	};
}

// Columnas con que se ve un reporte guardado: las suyas en el orden de Detalle
// (ORDEN_COLS, sin las fechas que su rol no tiene: el orden nunca lo eligió
// quien lo guardó). Si no le queda ninguna, las de inicio.
function colsDeGuardado(g: Guardado, permitidas: readonly string[]): Col[] {
	const cols = colsPermitidas(permitidas);
	const propias = cols.filter((c) => g.cols.includes(c));
	return colsDeTabla(propias).length
		? propias
		: cols.filter((c) => COLS_INICIO.includes(c));
}

type Props = {
	datos: Detalle;
	filtros: Filtros;
	cols: string[] | undefined;
	rep: string | undefined;
	actualizar: (cambios: Partial<Busqueda>) => void;
	guardados: ReturnType<typeof useGuardados>;
};

// Reporte en pantalla con sus columnas y encabezados. Un reporte guardado se
// abre con sus columnas; los predeterminados muestran las de "Columnas
// visibles" de Reportes (`cols`, el parámetro rcols). También lo usa "Descargar Excel". `fechas`: las que
// permite su rol; las otras no se muestran aunque el reporte las tenga.
export function verReporte(
	rep: string | undefined,
	lista: Guardado[] | null,
	cols: string[] | undefined,
	permitidas: readonly string[],
) {
	const reporte = reporteDe(rep, lista);
	const visibles = columnasVisibles(
		cols,
		permitidas,
		colsDeInicio(reporte.key),
	);
	const verCols: Col[] =
		reporte.tipo === "guardado"
			? colsDeGuardado(reporte.row, permitidas)
			: reporte.tipo === "falta"
				? []
				: visibles;
	const heads: Partial<Record<Col, string>> =
		reporte.tipo === "guardado" && esPredef(reporte.row.base)
			? PREDEF[reporte.row.base].heads
			: {};
	const titulo = (k: Col) =>
		reporte.tipo === "guardado" ? (heads[k] ?? lbl(k)) : lbl(k);
	return { reporte, visibles, verCols, titulo };
}

export function Constructor({
	datos,
	filtros,
	cols,
	rep,
	actualizar,
	guardados,
}: Props) {
	const { lista, escribir } = guardados;
	const permitidas = useColumnas();
	const { reporte, visibles, verCols, titulo } = verReporte(
		rep,
		lista,
		cols,
		permitidas,
	);
	const puede = usePuede();
	const tabla = useRef<HTMLDivElement>(null);
	const [rapido, setRapido] = useState({ msg: "", key: "" });

	const abre = (r: ClaveReporte) => puede(PERMISO_REPORTE[r]);

	const partes = filtroTexto(filtros);
	// Solo en el caption de la tabla, para lectores de pantalla y Claude en Chrome: a
	// pedido del dueño (2026-12-30) no se ve sobre la tabla.
	const conteo = verCols.length
		? textoConteo(datos) +
			(partes.length ? ` · Filtros: ${partes.join(" · ")}` : "") +
			"."
		: "";

	// Guarda un reporte nuevo con los filtros de arriba y lo abre. `de`: los
	// filtros del reporte que se copia, para conservar sus condiciones sobre
	// fechas que este rol no ve.
	const guardarNuevo = (
		nombre: string,
		colsNuevo: string[],
		base: string,
		de?: FiltrosGuardados,
	) => {
		const id = `r${Date.now().toString(36)}`;
		const actuales = filtrosActuales(filtros);
		const row: Guardado = {
			id,
			nombre: nombre.slice(0, 80),
			cols: colsNuevo,
			filtros: de ? conOcultasDe(actuales, de, permitidas) : actuales,
			base,
			creado: new Date().toISOString(),
		};
		try {
			escribir((l) => [...l, row]);
		} catch {
			setRapido({
				msg: "No se pudo guardar el reporte. Inténtalo de nuevo.",
				key: reporte.key,
			});
			return;
		}
		setRapido({
			msg: `Guardado en Mis reportes: “${row.nombre}”.`,
			key: `g:${id}`,
		});
		actualizar({ rep: `g:${id}` });
	};

	return (
		<section id="constructor" role="tabpanel" aria-labelledby="rb-dd">
			<div className="rb-shell">
				<Rail
					reporte={reporte}
					lista={lista}
					filas={datos.filtradas}
					visibles={visibles}
					actualizar={actualizar}
					crear={(nombre) => guardarNuevo(nombre, visibles, "")}
				>
					{/* Un reporte guardado se ve con sus columnas: no se eligen aquí. */}
					{reporte.tipo === "predef" && puede(Permiso.REPORTES_COLUMNAS) ? (
						<Columnas
							visibles={visibles}
							permitidas={colsPermitidas(permitidas)}
							inicio={colsDeInicio(reporte.key)(permitidas)}
							setCols={(next) =>
								actualizar({
									rcols: sonPorDefecto(
										next,
										permitidas,
										colsDeInicio(reporte.key),
									)
										? undefined
										: next,
								})
							}
						/>
					) : null}
				</Rail>
				<div className="rb-work">
					<Cabecera
						reporte={reporte}
						filtros={filtros}
						msg={rapido.key === reporte.key ? rapido.msg : ""}
						eliminar={(g) => {
							escribir((l) => l.filter((x) => x.id !== g.id));
							actualizar(abrirPredef(REPORTES.find(abre) ?? "produccion"));
						}}
						guardarFiltros={(g) => {
							try {
								escribir((l) =>
									l.map((x) =>
										x.id === g.id
											? {
													...x,
													filtros: conOcultasDe(
														filtrosActuales(filtros),
														x.filtros,
														permitidas,
													),
												}
											: x,
									),
								);
								setRapido({
									msg: `Filtros guardados en “${g.nombre}”.`,
									key: `g:${g.id}`,
								});
							} catch {
								setRapido({
									msg: "No se pudieron guardar los filtros. Inténtalo de nuevo.",
									key: `g:${g.id}`,
								});
							}
						}}
						guardarComoNuevo={(g) =>
							guardarNuevo(nombreSugerido(g.nombre), g.cols, g.base, g.filtros)
						}
					/>
					<BarraH tabla={tabla} id="tw-reporte" />
					<div className="rp-tablewrap" id="tw-reporte" ref={tabla}>
						<table className="rp-table" id="tabla-reporte">
							<caption className="sr-only">
								{reporte.t}: {conteo}
							</caption>
							<thead>
								<tr>
									{colsDeTabla(verCols).map((k) => (
										<Encabezado
											key={k}
											k={k}
											texto={titulo(k)}
											ord={filtros.ord}
											onOrden={() =>
												actualizar({ ord: sigOrden(filtros.ord, k) })
											}
										/>
									))}
								</tr>
							</thead>
							<Cuerpo
								// Lo desplegado no pasa de un reporte a otro.
								key={reporte.key}
								pendientes={reporte.tipo === "predef" && !!reporte.pendientes}
								filas={datos.filas}
								cols={verCols}
								glosario={datos.glosario}
							/>
						</table>
					</div>
					<Paginador
						datos={datos}
						tabla={tabla}
						irA={(pag) => actualizar({ pag })}
					/>
				</div>
			</div>
		</section>
	);
}

function Cuerpo({
	pendientes,
	filas,
	cols,
	glosario,
}: {
	pendientes: boolean;
	filas: FilaDetalle[];
	cols: Col[];
	glosario: Record<string, string>;
}) {
	const { abiertas, alternar } = useAbiertas();
	const tabla = colsDeTabla(cols);
	const conIcono = conTareas(cols);
	if (!tabla.length) return <tbody />;
	if (!filas.length)
		return (
			<tbody>
				<tr>
					<td className="vacio" colSpan={tabla.length}>
						Ningún registro cumple este reporte con los filtros actuales.
					</td>
				</tr>
			</tbody>
		);
	return (
		<tbody>
			{filas.map((r) => {
				// Con `pendientes` las filas empiezan desplegadas y el clic las cierra.
				const abierta = abiertas.has(r.fila) !== pendientes;
				const items = (r.info?.items ?? []).filter(
					(t) => !pendientes || t.pend,
				);
				return (
					<Fragment key={r.fila}>
						<tr>
							{tabla.map((k) => {
								const v = r[k] || "";
								if (k === "nombre_solicitud")
									return (
										<td key={k} className="w">
											<NombreConTareas
												r={r}
												abierta={abierta}
												conIcono={conIcono}
												soloPendientes={pendientes}
												onTareas={() => alternar(r.fila)}
											/>
										</td>
									);
								if (k === "estado" && v)
									return (
										<td key={k}>
											<EstadoConInfo
												estado={v}
												descripcion={glosario[v.trim()]}
											/>
										</td>
									);
								if (k === "id_solicitud" && !esVacio(v))
									return (
										<td key={k} className="id">
											<EnlaceSol sol={v.trim()} />
										</td>
									);
								return (
									<td
										key={k}
										className={
											k === "id_solicitud"
												? "id"
												: WIDE.has(k)
													? "w"
													: undefined
										}
									>
										{v}
									</td>
								);
							})}
						</tr>
						{conIcono && abierta && items.length ? (
							<SubfilaTareas items={items} span={tabla.length} />
						) : null}
					</Fragment>
				);
			})}
		</tbody>
	);
}

// --- Selector de reporte, menú y "+ Crear reporte" ----------------------------------

function Rail({
	reporte,
	lista,
	filas,
	visibles,
	actualizar,
	crear,
	children,
}: {
	reporte: Reporte;
	lista: Guardado[] | null;
	filas: number;
	visibles: Col[];
	actualizar: Props["actualizar"];
	crear: (nombre: string) => void;
	// Al final de la fila del reporte: Columnas visibles.
	children?: React.ReactNode;
}) {
	const [menu, setMenu] = useState(false);
	const [creando, setCreando] = useState(false);
	const permitidas = useColumnas();
	const puede = usePuede();
	const guarda = puede(Permiso.REPORTES_CREAR);
	const rail = useRef<HTMLElement>(null);
	const boton = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	// Cierra el menú al tocar fuera.
	useEffect(() => {
		if (!menu) return;
		const fuera = (ev: MouseEvent) => {
			if (!rail.current?.contains(ev.target as Node)) setMenu(false);
		};
		document.addEventListener("click", fuera);
		return () => document.removeEventListener("click", fuera);
	}, [menu]);
	// Al abrir, el foco va a la opción marcada.
	useEffect(() => {
		if (!menu) return;
		const m = menuRef.current;
		const f =
			m?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
			m?.querySelector<HTMLButtonElement>("button");
		f?.focus();
	}, [menu]);

	const elegir = (fn: () => void) => {
		setMenu(false);
		fn();
		boton.current?.focus();
	};
	const teclas = (ev: React.KeyboardEvent) => {
		const its = [
			...(menuRef.current?.querySelectorAll<HTMLButtonElement>(".rb-mi") ?? []),
		];
		const i = its.indexOf(document.activeElement as HTMLButtonElement);
		if (ev.key === "ArrowDown") {
			ev.preventDefault();
			(its[i + 1] ?? its[0])?.focus();
		} else if (ev.key === "ArrowUp") {
			ev.preventDefault();
			(its[i - 1] ?? its[its.length - 1])?.focus();
		} else if (ev.key === "Escape") {
			setMenu(false);
			boton.current?.focus();
		}
	};

	const opcion = (
		key: string,
		titulo: string,
		meta: string,
		fn: () => void,
	) => {
		const on = reporte.key === key;
		return (
			<button
				key={key}
				type="button"
				className={`rb-mi${on ? " on" : ""}`}
				role="menuitemradio"
				aria-checked={on}
				onClick={() => elegir(fn)}
			>
				<span className="rb-mi-ck">{on ? "✓" : ""}</span>
				<b>{titulo}</b>
				<span className="rb-mi-m">{meta}</span>
			</button>
		);
	};

	return (
		<nav
			className="rb-rail"
			id="lista-reportes"
			aria-label="Reportes"
			ref={rail}
		>
			<div className="rb-selbar">
				<button
					type="button"
					className="rb-dd"
					id="rb-dd"
					ref={boton}
					aria-haspopup="menu"
					aria-expanded={menu}
					onClick={() => {
						setMenu(!menu);
						setCreando(false);
					}}
				>
					<span className="rb-dd-k">Reporte</span>
					<span className="rb-dd-t">{reporte.t}</span>
					<span className="rb-dd-c" aria-hidden="true">
						{menu ? "▴" : "▾"}
					</span>
				</button>
				{guarda ? (
					<button
						type="button"
						className={`rp-pill rb-crear-btn${creando ? " on" : ""}`}
						aria-expanded={creando}
						onClick={() => {
							setMenu(false);
							setCreando(!creando);
						}}
					>
						+ Crear reporte
					</button>
				) : null}
				{reporte.tipo === "predef" ? (
					<span
						className="rb-lock"
						title="Este reporte no se puede editar ni borrar"
					>
						Predeterminado
					</span>
				) : null}
				{children}
			</div>
			{menu ? (
				<div
					className="rb-menu"
					role="menu"
					aria-label="Elegir reporte"
					ref={menuRef}
					tabIndex={-1}
					onKeyDown={teclas}
				>
					<p className="rb-mg">Predeterminados</p>
					{REPORTES.filter((r) => puede(PERMISO_REPORTE[r])).map((key) =>
						opcion(
							key,
							PREDEF[key].t,
							`${colsDeInicio(key)(permitidas).length} columnas`,
							() => actualizar(abrirPredef(key)),
						),
					)}
					{guarda ? <p className="rb-mg">Mis reportes</p> : null}
					{!guarda ? null : lista === null ? (
						<p className="rb-nota">Cargando tus reportes…</p>
					) : !lista.length ? (
						<p className="rb-nota">
							Aún no guardas reportes. Filtra en el panel de la derecha y pulsa
							“+ Crear reporte”.
						</p>
					) : (
						lista.map((g) =>
							opcion(
								`g:${g.id}`,
								g.nombre,
								`${colsDeGuardado(g, permitidas).length} columnas · ${fechaCorta(g.creado)}`,
								() =>
									actualizar({
										rep: `g:${g.id}`,
										rcols: undefined,
										...g.filtros,
									}),
							),
						)
					)}
				</div>
			) : null}
			{creando ? (
				<FormCrear
					lista={lista ?? []}
					filas={filas}
					visibles={visibles}
					cerrar={() => setCreando(false)}
					guardar={(nombre) => {
						setCreando(false);
						crear(nombre);
					}}
				/>
			) : null}
		</nav>
	);
}

// Crear reporte: solo pide el nombre y guarda los filtros del panel con las
// columnas visibles de Reportes.
function FormCrear({
	lista,
	filas,
	visibles,
	cerrar,
	guardar,
}: {
	lista: Guardado[];
	filas: number;
	visibles: Col[];
	cerrar: () => void;
	guardar: (nombre: string) => void;
}) {
	const [nombre, setNombre] = useState("");
	const [err, setErr] = useState("");
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => input.current?.focus(), []);

	const permitidas = useColumnas();
	const fOcultas = permitidas.filter(
		(c) => c !== "tareas" && !visibles.includes(c),
	).length;
	// Nombres usados: los predeterminados y los reportes que ya guardaste.
	const usados = new Set(
		[
			...Object.values(PREDEF).map((r) => r.t),
			...lista.map((g) => g.nombre),
		].map((x) => x.trim().toLowerCase()),
	);
	const base = nombreSugerido("Reporte");
	let sug = base;
	for (let i = 2; usados.has(sug.toLowerCase()); i++) sug = `${base} ${i}`;

	return (
		<form
			className="rb-crear"
			aria-label="Crear reporte"
			onSubmit={(ev) => {
				ev.preventDefault();
				const n = nombre.trim() || sug;
				if (usados.has(n.toLowerCase())) {
					const predef = Object.values(PREDEF).some(
						(r) => r.t.toLowerCase() === n.toLowerCase(),
					);
					setErr(
						predef
							? "Ese nombre es de un reporte predeterminado. Escribe otro nombre."
							: "Ya tienes un reporte con ese nombre. Escribe otro nombre.",
					);
					input.current?.focus();
					return;
				}
				guardar(n);
			}}
		>
			<b>Crear reporte</b>
			<span>
				Se guardan solo tus filtros del panel ({fmt(filas)} registros), con las{" "}
				{visibles.length} columnas visibles de la pestaña Reportes.
				{fOcultas
					? ` Las ${fOcultas === 1 ? "fecha que ocultaste no se guarda" : `${fOcultas} fechas que ocultaste no se guardan`} en el reporte.`
					: ""}
			</span>
			<label className="rb-crear-lbl">
				Nombre del reporte
				<input
					ref={input}
					type="text"
					id="rb-crear-nombre"
					maxLength={80}
					autoComplete="off"
					placeholder={sug}
					value={nombre}
					aria-invalid={err ? true : undefined}
					onChange={(ev) => {
						setNombre(ev.target.value);
						setErr("");
					}}
					onKeyDown={(ev) => {
						if (ev.key === "Escape") cerrar();
					}}
				/>
			</label>
			{err ? (
				<p className="rb-crear-err" role="alert">
					{err}
				</p>
			) : null}
			<div className="rb-crear-acts">
				<button type="submit" className="rp-pill rb-save">
					Guardar
				</button>
				<button type="button" className="rp-pill" onClick={cerrar}>
					Cancelar
				</button>
			</div>
		</form>
	);
}

// --- Cabecera del reporte con sus acciones ------------------------------------------

function Cabecera({
	reporte,
	filtros,
	msg,
	eliminar,
	guardarFiltros,
	guardarComoNuevo,
}: {
	reporte: Reporte;
	filtros: Filtros;
	msg: string;
	eliminar: (g: Guardado) => void;
	guardarFiltros: (g: Guardado) => void;
	guardarComoNuevo: (g: Guardado) => void;
}) {
	const [borrar, setBorrar] = useState("");
	const permitidas = useColumnas();
	const partes = filtroTexto(filtros);
	const filtrosTxt = partes.length
		? partes.join("; ")
		: "sin filtros (todas las filas)";
	const g = reporte.tipo === "guardado" ? reporte.row : null;
	// Se compara sin las condiciones sobre fechas que su rol no ve: tampoco se
	// aplican a los filtros de arriba.
	const igual = g
		? mismoFiltro(
				sinColsOcultas(g.filtros, permitidas),
				filtrosActuales(filtros),
			)
		: true;
	const ocultas = g ? tieneOcultas(g, permitidas) : false;
	// Sin el panel de filtros, la descripción no invita a usarlo.
	const d = usePuede()(Permiso.REPORTES_FILTROS)
		? reporte.d
		: reporte.d.replace(/; puedes [^;]*\.$/, ".");
	// Nada más que mostrar: sin la caja, que dejaría un espacio en blanco sobre la
	// tabla.
	if (reporte.tipo === "predef")
		return (
			<p className="sr-only" id="reporte-cabecera">
				{d}
			</p>
		);
	// En un reporte creado, la caja de filtros solo se ve cuando hay algo que hacer
	// o avisar; su texto de ayuda queda para lectores de pantalla.
	const soloAyuda = igual && !ocultas && !msg;
	return (
		<div className="rb-cab" id="reporte-cabecera">
			<div className="rb-cab-tx">
				{reporte.tipo === "falta" ? (
					<h2 className="rp-h2">{reporte.t}</h2>
				) : null}
				{d ? <p className={g ? "sr-only" : "rp-sub"}>{d}</p> : null}
			</div>
			{g ? (
				<>
					<div className="rb-acts">
						{borrar === g.id ? (
							<>
								<span className="rb-conf">
									¿Eliminar este reporte? No se puede deshacer.
								</span>
								<button
									type="button"
									className="rp-pill rb-danger"
									onClick={() => {
										setBorrar("");
										eliminar(g);
									}}
								>
									Eliminar
								</button>
								<button
									type="button"
									className="rp-pill"
									onClick={() => setBorrar("")}
								>
									Cancelar
								</button>
							</>
						) : (
							<button
								type="button"
								className="rp-pill rb-ghost"
								onClick={() => setBorrar(g.id)}
							>
								Eliminar
							</button>
						)}
					</div>
					<div className={soloAyuda ? "sr-only" : "rb-quick"}>
						<div className="rb-quick-tx">
							{igual ? (
								<>
									<b>Este reporte usa los filtros actuales</b>
									<span>
										Si cambias la segmentación, aquí podrás guardar los nuevos
										filtros. Filtros: {filtrosTxt}.
									</span>
								</>
							) : (
								<>
									<b>Cambiaste los filtros</b>
									<span>Nuevos filtros: {filtrosTxt}.</span>
								</>
							)}
							{ocultas ? (
								<span>
									Este reporte también filtra u ordena por fechas que tu rol no
									ve: aquí no se aplican, y se conservan si guardas.
								</span>
							) : null}
						</div>
						<div className="rb-quick-acts">
							{igual ? null : (
								<>
									<button
										type="button"
										className="rp-pill rb-save"
										onClick={() => guardarFiltros(g)}
									>
										Guardar filtros en este reporte
									</button>
									<button
										type="button"
										className="rp-pill"
										onClick={() => guardarComoNuevo(g)}
									>
										Guardar como reporte nuevo
									</button>
								</>
							)}
						</div>
						<p className="rb-quick-msg" aria-live="polite">
							{msg}
						</p>
					</div>
				</>
			) : null}
		</div>
	);
}
