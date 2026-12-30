// Pestaña "Detalle de solicitudes" (port de filtros.js de la web original):
// titular, columnas visibles y la tabla con sus tareas. `titulo` es el
// nombre de la pestaña.

import { Fragment, useEffect, useId, useRef, useState } from "react";
import {
	type Col,
	colsDeTabla,
	colsPermitidas,
	colsPorDefecto,
	columnasVisibles,
	esVacio,
	type Filtros,
	filtroTexto,
	fmt,
	type InfoTareas,
	lbl,
	sigOrden,
	type TareaVista,
	WIDE,
} from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import type { Detalle as DatosDetalle, FilaDetalle } from "#/server/balas";
import { BarraH } from "./BarraH";
import { useColumnas, usePuede } from "./Cuenta";
import { EstadoConInfo } from "./EstadoConInfo";
import { EnlaceSol } from "./Ficha";
import { Paginador, textoConteo } from "./Paginador";

type Props = {
	titulo: string;
	// Lo que va arriba del título (el buscador, que aquí no está en el panel).
	buscador?: React.ReactNode;
	// Lo que va bajo el título (el periodo y el filtro por estado).
	estados?: React.ReactNode;
	datos: DatosDetalle;
	filtros: Filtros;
	cols: string[] | undefined;
	actualizar: (cambios: Partial<Filtros> & { pag?: number }) => void;
	setCols: (cols: string[]) => void;
};

export function Detalle({
	titulo,
	buscador,
	estados,
	datos,
	filtros,
	cols,
	actualizar,
	setCols,
}: Props) {
	// Fechas que permite su rol: las demás no son columnas para él.
	const permitidas = useColumnas();
	const puede = usePuede();
	const visibles = columnasVisibles(cols, permitidas);
	const tabla = useRef<HTMLDivElement>(null);
	const partes = filtroTexto(filtros);
	const conteo =
		textoConteo(datos) +
		` · ${fmt(datos.hoja)} en la hoja` +
		(partes.length ? ` · Filtros: ${partes.join(" · ")}` : "") +
		".";

	return (
		<section id="detalle" role="tabpanel">
			<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
				{buscador ? <search className="rp-buscar">{buscador}</search> : null}
				{/* El nombre ya se ve en su pestaña: aquí queda solo
				    para lectores de pantalla (a pedido del dueño, 2026-12-28). */}
				<div className="sr-only">
					<h2 className="rp-h2">{titulo}</h2>
					{/* El subtítulo y el titular no se ven (a pedido del dueño, 2026-12-24),
					    pero quedan para lectores de pantalla y para Claude en Chrome. */}
					<p className="sr-only">
						Todas las columnas de la hoja Reqs_instalados_V1, con los filtros{" "}
						del botón Filtros y el buscador de arriba.
					</p>
				</div>
				{estados}
				<p className="sr-only" id="titular">
					Con los filtros actuales hay <b>{fmt(datos.unicas)}</b> solicitudes (
					<b>{fmt(datos.filtradas)}</b> registros por equipo):{" "}
					<b>{fmt(datos.prd)}</b> en Producción, <b>{fmt(datos.pre)}</b> en
					Pre-Producción y <b>{fmt(datos.sin)}</b> sin estado.
				</p>
				{puede(Permiso.SOLICITUDES_COLUMNAS) ? (
					<Columnas
						conteo={conteo}
						visibles={visibles}
						permitidas={colsPermitidas(permitidas)}
						setCols={setCols}
						inicio={colsPorDefecto(permitidas)}
					/>
				) : (
					<p className="rp-cnt">{conteo}</p>
				)}
				<BarraH tabla={tabla} id="tw-detalle" />
				<div className="rp-tablewrap" id="tw-detalle" ref={tabla}>
					<table className="rp-table">
						<caption className="sr-only">
							{titulo}: {conteo}
						</caption>
						<thead>
							<tr>
								{colsDeTabla(visibles).map((k) => (
									<Encabezado
										key={k}
										k={k}
										ord={filtros.ord}
										onOrden={() =>
											actualizar({ ord: sigOrden(filtros.ord, k) })
										}
									/>
								))}
							</tr>
						</thead>
						<Cuerpo
							filas={datos.filas}
							ayuda={ayudaSinFilas(puede)}
							cols={visibles}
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
		</section>
	);
}

// Cómo volver a ver filas, solo con los controles que tiene a la vista.
function ayudaSinFilas(puede: (p: Permiso) => boolean) {
	const pasos = [
		puede(Permiso.SOLICITUDES_BUSCADOR) && "borra la búsqueda",
		puede(Permiso.SOLICITUDES_PERIODO) && "amplía el periodo",
		puede(Permiso.SOLICITUDES_ESTADOS) && "usa “Quitar estados”",
		puede(Permiso.SOLICITUDES_FILTROS) && "revisa el botón Filtros",
	].filter((p) => p !== false);
	if (!pasos.length) return "";
	const texto = new Intl.ListFormat("es", { type: "disjunction" }).format(
		pasos,
	);
	return `${texto[0].toUpperCase()}${texto.slice(1)}.`;
}

export function Encabezado({
	k,
	ord,
	onOrden,
	texto,
}: {
	k: string;
	ord: string;
	onOrden: () => void;
	texto?: string;
}) {
	const est = ord === k ? "ascending" : ord === `-${k}` ? "descending" : "none";
	return (
		<th
			scope="col"
			className="ord"
			tabIndex={0}
			aria-sort={est}
			title={
				est === "none"
					? "Ordenar por esta columna"
					: est === "ascending"
						? "Ordenado de menor a mayor. Clic para invertir"
						: "Ordenado de mayor a menor. Clic para volver al orden del Excel"
			}
			onClick={onOrden}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					onOrden();
				}
			}}
		>
			{texto ?? lbl(k)}
			<span className="ord-ar" aria-hidden="true">
				{est === "ascending" ? "▲" : est === "descending" ? "▼" : "↕"}
			</span>
		</th>
	);
}

const tTxt = (info: { n: number; pend: number }) =>
	info.pend
		? `${info.pend} de ${info.n} pendiente${info.pend > 1 ? "s" : ""}`
		: `${info.n} concluida${info.n > 1 ? "s" : ""}`;

function Cuerpo({
	filas,
	ayuda,
	cols,
	glosario,
}: {
	filas: FilaDetalle[];
	// Cómo quitar los filtros cuando ninguna fila los cumple.
	ayuda: string;
	cols: Col[];
	glosario: Record<string, string>;
}) {
	const { abiertas, alternar } = useAbiertas();
	const tabla = colsDeTabla(cols);
	const conIcono = conTareas(cols);
	if (!filas.length)
		return (
			<tbody>
				<tr>
					<td className="vacio" colSpan={tabla.length}>
						Ninguna solicitud cumple estos filtros. {ayuda}
					</td>
				</tr>
			</tbody>
		);
	return (
		<tbody>
			{filas.map((r) => {
				const abierta = abiertas.has(r.fila);
				return (
					<Fragment key={r.fila}>
						<tr>
							{tabla.map((k) => (
								<Celda
									key={k}
									k={k}
									r={r}
									abierta={abierta}
									conIcono={conIcono}
									onTareas={() => alternar(r.fila)}
									glosario={glosario}
								/>
							))}
						</tr>
						{conIcono && abierta && r.info ? (
							<SubfilaTareas items={r.info.items} span={tabla.length} />
						) : null}
					</Fragment>
				);
			})}
		</tbody>
	);
}

function Celda({
	k,
	r,
	abierta,
	conIcono,
	onTareas,
	glosario,
}: {
	k: Col;
	r: FilaDetalle;
	abierta: boolean;
	conIcono: boolean;
	onTareas: () => void;
	glosario: Record<string, string>;
}) {
	const v = r[k] || "";
	// En celular cada fila es una tarjeta y estas marcas ubican y rotulan el dato.
	const marca = { "data-k": k, "data-l": lbl(k) };
	if (k === "nombre_solicitud")
		return (
			<td className="w" {...marca}>
				<NombreConTareas
					r={r}
					abierta={abierta}
					conIcono={conIcono}
					onTareas={onTareas}
				/>
			</td>
		);
	if (k === "estado" && v)
		return (
			<td {...marca}>
				<EstadoConInfo estado={v} descripcion={glosario[v.trim()]} />
			</td>
		);
	if (k === "id_solicitud" && !esVacio(v))
		return (
			<td className="id" {...marca}>
				<EnlaceSol sol={v.trim()} />
			</td>
		);
	return (
		<td
			className={k === "id_solicitud" ? "id" : WIDE.has(k) ? "w" : undefined}
			{...marca}
		>
			{v}
		</td>
	);
}

// Registros con sus tareas desplegadas bajo la fila (Detalle y Constructor).
export function useAbiertas() {
	const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
	const alternar = (fila: string) =>
		setAbiertas((s) => {
			const n = new Set(s);
			if (n.has(fila)) n.delete(fila);
			else n.add(fila);
			return n;
		});
	return { abiertas, alternar };
}

// El ícono de tareas va junto al nombre: se ve si están elegidas las dos
// columnas, Nombre de la solicitud y Tareas. Sin él no hay cómo abrir ni cerrar
// las tareas bajo la fila.
export const conTareas = (cols: readonly Col[]) =>
	cols.includes("nombre_solicitud") && cols.includes("tareas");

// Nombre de la solicitud con el ícono de sus tareas a la derecha (Detalle y
// Constructor), si Tareas está entre las columnas visibles (`conIcono`). Las
// filas sin tareas dejan el lugar vacío, así los íconos quedan alineados como
// una columna sin serlo (a pedido del dueño, 2026-12-24).
export function NombreConTareas({
	r,
	abierta,
	conIcono,
	soloPendientes,
	onTareas,
}: {
	r: FilaDetalle;
	abierta: boolean;
	conIcono: boolean;
	// Debajo solo se despliegan las pendientes (Reporte tareas pendientes).
	soloPendientes?: boolean;
	onTareas: () => void;
}) {
	if (!conIcono) return <>{r.nombre_solicitud || ""}</>;
	return (
		<div className="rp-nom">
			<span>{r.nombre_solicitud || ""}</span>
			<div className="rp-nom-t">
				{r.info ? (
					<TareasEnNombre
						info={r.info}
						sol={r.id_solicitud}
						abierta={abierta}
						soloPendientes={soloPendientes}
						onClick={onTareas}
					/>
				) : null}
			</div>
		</div>
	);
}

export function SubfilaTareas({
	items,
	span,
}: {
	items: TareaVista[];
	span: number;
}) {
	return (
		<tr className="rp-subtr">
			<td colSpan={span}>
				<TablaTareas items={items} />
			</td>
		</tr>
	);
}

// Tareas junto al nombre de la solicitud (a pedido del dueño, 2026-12-24, para
// no tener que ir hasta la columna Tareas): cuántas están pendientes, o ✓ si
// están todas concluidas. Al pasar el mouse (o llegar con el teclado)
// muestra solo las pendientes; al hacer clic despliega todas bajo la fila, como
// la columna Tareas. El globo es un popover nativo, para que el scroll de la
// tabla no lo recorte.
const MAX_GLOBO = 6;
export function TareasEnNombre({
	info,
	sol,
	abierta,
	soloPendientes,
	onClick,
}: {
	info: InfoTareas & { alerta: boolean };
	sol: string;
	abierta: boolean;
	soloPendientes?: boolean;
	onClick: () => void;
}) {
	const id = useId();
	const boton = useRef<HTMLButtonElement>(null);
	const globo = useRef<HTMLDivElement>(null);
	const pendientes = info.items.filter((t) => t.pend);
	const ocultar = () => {
		if (globo.current?.matches(":popover-open")) globo.current.hidePopover();
	};
	// Bajo el ícono, sin salirse de la ventana por la derecha.
	const mostrar = () => {
		const b = boton.current?.getBoundingClientRect();
		const g = globo.current;
		if (!b || !g || g.matches(":popover-open")) return;
		const ancho = Math.min(340, window.innerWidth - 16);
		g.style.top = `${b.bottom + 6}px`;
		g.style.left = `${Math.max(8, Math.min(b.left - 12, window.innerWidth - ancho - 8))}px`;
		g.showPopover();
		// Al desplazarse la tabla o la página deja de estar junto al ícono.
		window.addEventListener("scroll", ocultar, { capture: true, once: true });
	};
	const cuantas = soloPendientes
		? "las tareas pendientes"
		: info.n === 1
			? "la tarea"
			: `las ${info.n} tareas`;
	return (
		<>
			<button
				type="button"
				ref={boton}
				className={`rp-tn ${info.pend ? "pend" : "ok"}${info.alerta ? " alerta" : ""}`}
				aria-expanded={abierta}
				aria-describedby={id}
				aria-label={`${abierta ? "Ocultar" : "Ver"} tareas de la solicitud ${sol}: ${tTxt(info)}${info.alerta ? ". Hay una tarea con datos que no coinciden con este registro" : ""}`}
				onClick={() => {
					ocultar();
					onClick();
				}}
				onPointerEnter={(e) => {
					if (e.pointerType === "mouse") mostrar();
				}}
				onPointerLeave={ocultar}
				onFocus={(e) => {
					if (e.currentTarget.matches(":focus-visible")) mostrar();
				}}
				onBlur={ocultar}
				onKeyDown={(e) => {
					if (e.key === "Escape") ocultar();
				}}
			>
				{info.pend || "✓"}
			</button>
			<div
				id={id}
				ref={globo}
				popover="manual"
				className="gl-pop rp-tn-pop"
				role="tooltip"
			>
				{pendientes.length ? (
					<>
						<b>
							{pendientes.length === 1
								? "1 tarea pendiente"
								: `${pendientes.length} tareas pendientes`}
						</b>
						<ul>
							{pendientes.slice(0, MAX_GLOBO).map((t) => (
								<li key={t.id_tarea}>
									{t.tarea || "Sin nombre"}
									<small>
										Fin {t.fecha_fin_tarea || "sin fecha"} ·{" "}
										{t.Responsable || "sin responsable"}
									</small>
								</li>
							))}
						</ul>
						{pendientes.length > MAX_GLOBO ? (
							<p className="pista">Y {pendientes.length - MAX_GLOBO} más.</p>
						) : null}
					</>
				) : (
					<>
						<b>Sin tareas pendientes</b>
						<p>
							{info.n === 1
								? "1 tarea concluida."
								: `${info.n} tareas concluidas.`}
						</p>
					</>
				)}
				{info.alerta ? (
					<p className="aviso">
						Hay una tarea con datos que no coinciden con este registro.
					</p>
				) : null}
				<p className="pista">
					Clic para {abierta ? "ocultar" : "ver"} {cuantas} debajo.
				</p>
			</div>
		</>
	);
}

export function TablaTareas({
	items,
	conSol = false,
}: {
	items: TareaVista[];
	conSol?: boolean;
}) {
	const cab = conSol
		? [
				"ID tarea",
				"Solicitud",
				"Nombre / proyecto",
				"Equipo",
				"Tarea",
				"Estado",
				"Fecha fin",
				"Responsable",
				"Comentarios",
			]
		: [
				"ID tarea",
				"Tarea",
				"Estado",
				"Fecha fin",
				"Responsable",
				"Comentarios",
			];
	return (
		<table className="rp-subt">
			<thead>
				<tr>
					{cab.map((h) => (
						<th key={h} scope="col">
							{h}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{items.map((t) => (
					<tr key={t.id_tarea}>
						<td className="id">{t.id_tarea || "—"}</td>
						{conSol ? (
							<>
								<td>
									{t.solicitud && !/^-+$/.test(t.solicitud) ? t.solicitud : "—"}
								</td>
								<td>{t.nombre_solicitud || "—"}</td>
								<td>{t.equipo || "Sin equipo"}</td>
							</>
						) : null}
						<td>
							{t.tarea || "—"}
							{t.aviso ? (
								<span
									className={`rp-aviso${t.aviso === "Sin equipo" ? " suave" : ""}`}
								>
									{t.aviso}
								</span>
							) : null}
						</td>
						<td>
							<span className={`rp-tst ${t.pend ? "pend" : "ok"}`}>
								{t.estado_tarea_solicitud || "Sin estado"}
							</span>
						</td>
						<td>{t.fecha_fin_tarea || "—"}</td>
						<td>{t.Responsable || "—"}</td>
						<td>{t.Comentarios || ""}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

// "Columnas visibles": vistas predefinidas y casillas por columna. También en
// Reportes, con sus propias columnas.
// `C`: las columnas de solicitudes o, en la pestaña Tareas, las de una tarea.
export function Columnas<C extends string>({
	conteo,
	visibles,
	permitidas,
	setCols,
	inicio,
	titulo = "Columnas",
	nombre = lbl,
}: {
	// Sin él (en Reportes) queda solo el botón.
	conteo?: string;
	visibles: C[];
	// Las columnas que su rol puede ver (sin las fechas que no tiene).
	permitidas: C[];
	setCols: (cols: C[]) => void;
	// Las que se ven al entrar, para volver a ellas con un clic.
	inicio: C[];
	titulo?: string;
	nombre?: (c: C) => string;
}) {
	const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
	const caja = useRef<HTMLDivElement>(null);
	const pop = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!pos) return;
		const fuera = (e: MouseEvent) => {
			if (!pop.current?.contains(e.target as Node)) setPos(null);
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === "Escape") setPos(null);
		};
		document.addEventListener("click", fuera);
		document.addEventListener("keydown", esc);
		return () => {
			document.removeEventListener("click", fuera);
			document.removeEventListener("keydown", esc);
		};
	}, [pos]);
	const on = new Set<string>(visibles);
	const ancho = caja.current?.clientWidth ?? 800;
	return (
		<div className="rp-colsbar" id="columnas-detalle" ref={caja}>
			{conteo ? <p className="rp-cnt">{conteo}</p> : null}
			<button
				type="button"
				className="rp-pill"
				id="cols-open"
				aria-haspopup="true"
				aria-expanded={!!pos}
				onClick={(e) => {
					e.stopPropagation();
					const b = e.currentTarget;
					setPos(
						pos
							? null
							: { left: b.offsetLeft, top: b.offsetTop + b.offsetHeight + 6 },
					);
				}}
			>
				<span className="k">Columnas visibles:</span>
				<span>
					{visibles.length} de {permitidas.length}
				</span>
			</button>
			<div
				className="rp-pop"
				ref={pop}
				style={
					pos
						? {
								left: Math.max(0, Math.min(pos.left, ancho - 300)),
								top: pos.top,
							}
						: undefined
				}
			>
				{pos ? (
					<>
						{/* Sin las vistas Gerencia ni Producción y comunicación del original (a
						    pedido del dueño, 2026-12-28). */}
						<div className="rp-opts">
							{(
								[
									["Todas las columnas", permitidas],
									["Columnas del inicio", inicio],
								] as const
							).map(([t, c]) => (
								<button
									key={t}
									type="button"
									className="rp-opt"
									style={{
										border: 0,
										background: "none",
										width: "100%",
										textAlign: "left",
										font: "inherit",
										fontSize: 13,
										color: "inherit",
									}}
									onClick={() => setCols([...c])}
								>
									{t}
								</button>
							))}
						</div>
						<h4>{titulo}</h4>
						<div className="rp-opts">
							{permitidas.map((c) => (
								<label key={c} className="rp-opt">
									<input
										type="checkbox"
										checked={on.has(c)}
										onChange={(e) => {
											const s = new Set<string>(visibles);
											if (e.target.checked) s.add(c);
											else s.delete(c);
											const next = permitidas.filter((k) => s.has(k));
											// Siempre queda al menos una columna en la tabla (Tareas sola no
											// dibuja ninguna).
											setCols(
												next.some((k) => k !== "tareas")
													? next
													: permitidas.filter((k) => s.has(k) || k === c),
											);
										}}
									/>
									<span>
										{c === "tareas"
											? "Tareas (ícono junto al nombre)"
											: nombre(c)}
									</span>
								</label>
							))}
						</div>
					</>
				) : null}
			</div>
		</div>
	);
}
