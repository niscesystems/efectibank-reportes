// Pestaña "Tareas Solicitudes": la hoja Tareas agrupada por solicitud (a pedido
// del dueño, 2026-12-28; la web original mostraba una fila por tarea), con el
// número de pendientes, y al abrir una fila todas sus tareas. La vista, la
// búsqueda y el panel "Filtros de tareas" son del original (filtros.js). Los
// filtros de solicitudes no se aplican aquí.

import { Fragment, useEffect, useRef, useState } from "react";
import {
	alternarVista,
	atajos,
	COLS_TAREA,
	COLS_TAREA_INICIO,
	type ColTarea,
	esVacio,
	type FilaTarea,
	type FiltrosTareas,
	fmt,
	type GrupoTareas,
	sigOrden,
	TS_LBL,
	TS_SEGS,
	tsElim,
	tsPend,
	vistasDe,
} from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import type { Tareas as DatosTareas } from "#/server/balas";
import { usePuede } from "./Cuenta";
import { Columnas, Encabezado, useAbiertas } from "./Detalle";
import { EnlaceSol } from "./Ficha";
import { IconoBorrar, Lista } from "./PanelFiltros";

type Props = {
	datos: DatosTareas;
	f: FiltrosTareas;
	actualizar: (cambios: Partial<FiltrosTareas>) => void;
};

export function Tareas({
	datos,
	f,
	cols,
	actualizar,
	setCols,
}: Props & {
	cols: ColTarea[];
	setCols: (cols: ColTarea[] | undefined) => void;
}) {
	const { abiertas, alternar } = useAbiertas();
	const puede = usePuede();
	const busca = puede(Permiso.TAREAS_BUSCADOR);
	const vistas = vistasDe(f.tv);
	const n = datos.nFiltros;
	const g = datos.grupos.length;
	const pend = datos.grupos.reduce((s, x) => s + x.pend, 0);
	const conteo = datos.total
		? `${fmt(g)} ${g === 1 ? "solicitud o tema" : "solicitudes o temas"} · ${fmt(pend)} ${pend === 1 ? "tarea pendiente" : "tareas pendientes"}` +
			(n
				? ` · ${n} ${n === 1 ? "filtro de tareas aplicado" : "filtros de tareas aplicados"}`
				: "") +
			"."
		: "La hoja Tareas no tiene tareas o no se encontró en el archivo.";

	return (
		<section id="tareas-solicitudes" role="tabpanel" aria-labelledby="ts-t">
			<div>
				<h2 className="rp-h2" id="ts-t">
					Tareas
				</h2>
				<p className="rp-sub">Toca una solicitud para ver todas sus tareas.</p>
				{/* No se ve (a pedido del dueño, 2026-12-24); queda para lectores de
				    pantalla y Claude en Chrome. */}
				<p className="sr-only">
					Los filtros de solicitudes de las demás pestañas no se aplican aquí:
					esta pestaña usa su propio panel, Filtros de tareas.
				</p>
			</div>
			{busca ? (
				<div className="ts-bar">
					{/* biome-ignore lint/a11y/useSemanticElements: mismo marcado que la web original (un fieldset cambia el diseño) */}
					<div className="rp-seg" role="group" aria-label="Qué tareas ver">
						{datos.vistas.map((v) => (
							<button
								key={v.k}
								type="button"
								className={vistas.includes(v.k) ? "on" : ""}
								aria-pressed={vistas.includes(v.k)}
								onClick={() => actualizar({ tv: alternarVista(f.tv, v.k) })}
							>
								{v.t}
								<span className="n">{fmt(v.n)}</span>
							</button>
						))}
					</div>
					<BuscarTareas q={f.tq} onCambio={(tq) => actualizar({ tq })} />
				</div>
			) : null}
			{datos.total && puede(Permiso.TAREAS_COLUMNAS) ? (
				<Columnas
					conteo={conteo}
					visibles={cols}
					permitidas={[...COLS_TAREA]}
					inicio={COLS_TAREA_INICIO}
					titulo="Al abrir una solicitud"
					nombre={(c) => TS_LBL[c]}
					setCols={(next) => {
						setCols(
							next.join() === COLS_TAREA_INICIO.join() ? undefined : next,
						);
						// Con todo cerrado no se vería el cambio: se abre la primera.
						const primera = datos.grupos[0];
						if (primera && !datos.grupos.some((x) => abiertas.has(x.clave)))
							alternar(primera.clave);
					}}
				/>
			) : (
				<p className="rp-cnt">{conteo}</p>
			)}
			{datos.total ? (
				<div className="rp-tablewrap tp">
					<table className="rp-table tp-t" id="tabla-tareas">
						<caption className="sr-only">
							Tareas por solicitud: {conteo}
						</caption>
						<thead>
							<tr>
								{(["solicitud", "nombre_solicitud"] as const).map((k) => (
									<Encabezado
										key={k}
										k={k}
										texto={TS_LBL[k]}
										ord={f.tord}
										onOrden={() => actualizar({ tord: sigOrden(f.tord, k) })}
									/>
								))}
								<th scope="col" className="tp-num">
									Tareas<span className="sr-only"> pendientes</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{!g ? (
								<tr>
									<td className="vacio" colSpan={3}>
										Ninguna tarea coincide.
										{busca ? " Cambia la vista o borra la búsqueda." : null}
										{puede(Permiso.TAREAS_FILTROS)
											? " Usa “Borrar todas” en el panel de filtros."
											: null}
									</td>
								</tr>
							) : (
								datos.grupos.map((x) => (
									<Grupo
										key={x.clave}
										g={x}
										cols={cols}
										abierto={abiertas.has(x.clave)}
										alternar={() => alternar(x.clave)}
									/>
								))
							)}
						</tbody>
					</table>
				</div>
			) : null}
		</section>
	);
}

// Una solicitud y, abierta, sus tareas. El botón del número cubre toda la fila
// (reporteria-app.css): se abre tocando en cualquier parte menos en el número de
// solicitud, que lleva a su ficha.
function Grupo({
	g,
	cols,
	abierto,
	alternar,
}: {
	g: GrupoTareas;
	cols: ColTarea[];
	abierto: boolean;
	alternar: () => void;
}) {
	const n = g.tareas.length;
	const nombre = g.nombre || "Sin nombre";
	const cuantas = `${n} ${n === 1 ? "tarea" : "tareas"}`;
	const texto = g.pend
		? `${g.pend} ${g.pend === 1 ? "pendiente" : "pendientes"} de ${cuantas}`
		: `${cuantas}, ninguna pendiente`;
	return (
		<Fragment>
			<tr className={`tp-fila${abierto ? " on" : ""}`}>
				<td className="id">
					{g.solicitud ? (
						<EnlaceSol sol={g.solicitud} />
					) : (
						<span className="tp-sinsol">Sin SOL</span>
					)}
				</td>
				<td className="tp-nom">{nombre}</td>
				<td className="tp-num">
					<button
						type="button"
						className="tp-btn"
						aria-expanded={abierto}
						aria-label={`${nombre}: ${texto}`}
						title={texto}
						onClick={alternar}
					>
						<b className={g.pend ? undefined : "ok"}>{g.pend || "✓"}</b>
						<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
							<path d="M2.5 5h11L8 12z" fill="currentColor" />
						</svg>
					</button>
				</td>
			</tr>
			{abierto ? (
				<tr className="tp-det">
					<td colSpan={3}>
						<table className="tp-sub">
							<caption className="sr-only">Tareas de {nombre}</caption>
							<thead>
								<tr>
									{cols.map((c) => (
										<th key={c} scope="col">
											{TS_LBL[c]}
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								{g.tareas.map((r) => (
									<tr
										key={r.fila}
										className={tsElim(r) ? "ts-elim" : undefined}
									>
										{cols.map((c) => (
											<CeldaTarea key={c} c={c} r={r} />
										))}
									</tr>
								))}
							</tbody>
						</table>
					</td>
				</tr>
			) : null}
		</Fragment>
	);
}

// data-l es el nombre que lleva el dato en celular, donde no hay cabecera.
function CeldaTarea({ c, r }: { c: ColTarea; r: FilaTarea }) {
	const vacio = esVacio(r[c]);
	if (c === "tarea") return <td className="tp-tar">{vacio ? "—" : r[c]}</td>;
	if (c === "Comentarios")
		return <td className="tp-com">{vacio ? "" : r[c]}</td>;
	if (c === "estado_tarea_solicitud")
		return (
			<td>
				<span className={`rp-tst ${vacio ? "sin" : tsPend(r) ? "pend" : "ok"}`}>
					{vacio ? "Sin estado" : r[c]}
				</span>
			</td>
		);
	return <td data-l={TS_LBL[c]}>{vacio ? "—" : r[c]}</td>;
}

// La búsqueda se aplica mientras se escribe, con una pausa corta.
function BuscarTareas({
	q,
	onCambio,
}: {
	q: string;
	onCambio: (q: string) => void;
}) {
	const [valor, setValor] = useState(q);
	const enfocado = useRef(false);
	useEffect(() => {
		if (!enfocado.current) setValor(q);
	}, [q]);
	useEffect(() => {
		if (valor === q) return;
		const t = setTimeout(() => onCambio(valor), 250);
		return () => clearTimeout(t);
	}, [valor, q, onCambio]);
	return (
		<input
			className="ts-q"
			id="ts-q"
			type="search"
			placeholder="Buscar en cualquier columna"
			aria-label="Buscar tareas"
			value={valor}
			onChange={(e) => setValor(e.target.value)}
			onFocus={() => {
				enfocado.current = true;
			}}
			onBlur={() => {
				enfocado.current = false;
			}}
		/>
	);
}

// Panel "Filtros de tareas": Equipo, Estado, Responsable y Fecha fin.
export function PanelTareas({ datos, f, actualizar }: Props) {
	const [sec, setSec] = useState("equipo");
	const actF = f.tsin || !!f.tfa || !!f.tfb;
	const nAct = datos.nFiltros;
	const fijarTf = (c: string, sel: string[]) => {
		const tf = { ...f.tf };
		if (sel.length) tf[c] = sel;
		else delete tf[c];
		actualizar({ tf });
	};
	const fecha = (a: string, b: string) => {
		const [x, y] = a && b && a > b ? [b, a] : [a, b];
		actualizar({ tfa: x, tfb: y, tsin: false });
	};

	const cabeza = (
		key: string,
		nombre: string,
		n: number,
		borrar: () => void,
	) => {
		const abierto = sec === key;
		return (
			<div className="sg-bh">
				<h3>
					<button
						type="button"
						className="sg-tg"
						aria-expanded={abierto}
						onClick={() => setSec(abierto ? "" : key)}
					>
						<span className="sg-tn">{nombre}</span>
						{n ? (
							<span className="sg-cnt">
								{n}
								<span className="sr-only"> elegidos</span>
							</span>
						) : null}
						<span className="sg-chev">{abierto ? "▾" : "▸"}</span>
					</button>
				</h3>
				<button
					type="button"
					className="sg-x"
					disabled={!n}
					title={
						n ? `Borrar selección de ${nombre}` : `Sin selección en ${nombre}`
					}
					aria-label={`Borrar selección de ${nombre}`}
					onClick={borrar}
				>
					<IconoBorrar />
				</button>
			</div>
		);
	};
	const clase = (key: string, act: boolean) =>
		`sg-box${sec === key ? " abierto" : ""}${act ? " act" : ""}`;
	const hoy = atajos();
	const elegido = hoy.findIndex(([, a, b]) => f.tfa === a && f.tfb === b);

	return (
		<div className="rp-wrap" id="ts-panel">
			<div className="sg" id="ts-segmentacion">
				<div className="sg-head">
					<div className="sg-tit">
						<h2>Filtros de tareas</h2>
						<p>
							Solo para esta pestaña. Toca un filtro para ver sus valores y
							marca uno o varios.
						</p>
					</div>
					<div className="sg-acts">
						{nAct ? (
							<button
								type="button"
								className="rp-link"
								onClick={() =>
									actualizar({ tf: {}, tfa: "", tfb: "", tsin: false })
								}
							>
								Borrar todas
							</button>
						) : null}
					</div>
				</div>
				<div className="sg-grid">
					{TS_SEGS.map(([c, nombre, vacioTxt]) => {
						const sel = f.tf[c] ?? [];
						const seg = datos.segmentos.find((s) => s.col === c) ?? {
							col: c,
							larga: false,
							items: [],
						};
						return (
							<section
								key={c}
								className={clase(c, sel.length > 0)}
								aria-label={`Filtro ${nombre}`}
							>
								{cabeza(c, nombre, sel.length, () => fijarTf(c, []))}
								<Lista
									seg={seg}
									nombre={nombre}
									sel={sel}
									txt={(k) => (k === "__vacio" ? vacioTxt : k)}
									unidad="tareas"
									buscarTxt={`Buscar entre ${seg.items.length} valores`}
									onAlternar={(k) =>
										fijarTf(
											c,
											sel.includes(k)
												? sel.filter((x) => x !== k)
												: [...sel, k],
										)
									}
								/>
							</section>
						);
					})}
					<section
						className={clase("fecha", actF)}
						aria-label="Filtro Fecha fin"
					>
						{cabeza("fecha", "Fecha fin", actF ? 1 : 0, () =>
							actualizar({ tfa: "", tfb: "", tsin: false }),
						)}
						<div className={`sg-dl${f.tfa || f.tfb ? " on" : ""}`}>
							<CampoFecha
								valor={f.tfa}
								nombre="desde"
								desactivado={f.tsin}
								onCambio={(v) => fecha(v, f.tfb)}
							/>
							<span className="sg-guion">a</span>
							<CampoFecha
								valor={f.tfb}
								nombre="hasta"
								desactivado={f.tsin}
								onCambio={(v) => fecha(f.tfa, v)}
							/>
							<select
								className="sg-at"
								disabled={f.tsin}
								aria-label="Atajos para fecha fin"
								value={elegido >= 0 ? String(elegido) : ""}
								onChange={(e) => {
									const at = hoy[+e.target.value];
									if (e.target.value !== "" && at) fecha(at[1], at[2]);
								}}
							>
								<option value="">Atajos</option>
								{hoy.map(([nom], i) => (
									<option key={nom} value={String(i)}>
										{nom}
									</option>
								))}
							</select>
						</div>
						<label className="sg-ck">
							<input
								type="checkbox"
								checked={f.tsin}
								onChange={(e) =>
									actualizar({ tfa: "", tfb: "", tsin: e.target.checked })
								}
							/>
							<span>Solo sin fecha fin ({fmt(datos.nSinFecha)})</span>
						</label>
						<p className="sg-res">
							{actF
								? `${fmt(datos.filas.length)} tareas cumplen la fecha.`
								: "Elige un rango, un atajo o marca “Solo sin fecha fin”."}
						</p>
					</section>
				</div>
			</div>
		</div>
	);
}

function CampoFecha({
	valor,
	nombre,
	desactivado,
	onCambio,
}: {
	valor: string;
	nombre: string;
	desactivado: boolean;
	onCambio: (v: string) => void;
}) {
	return (
		<input
			key={`${nombre}-${valor}`}
			type="date"
			className="sg-d"
			min="2000-01-01"
			max="2099-12-31"
			defaultValue={valor}
			disabled={desactivado}
			aria-label={`Fecha fin: ${nombre}`}
			onChange={(e) => {
				const i = e.currentTarget;
				if (i.value && !i.validity.valid) return;
				onCambio(i.value);
			}}
		/>
	);
}
