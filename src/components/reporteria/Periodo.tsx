// Periodo de Solicitudes (a pedido del dueño, 2026-12-28): una lista con la
// fecha que se mira, atajos y un rango. Actualiza los estados del recorrido y la
// tabla. Va en el parámetro `per` de la URL, aparte de las fechas del panel, y
// solo rige en esta pestaña.

import { useEffect, useRef } from "react";
import {
	COLS_PERIODO,
	type Filtros,
	fmt,
	lbl,
	periodosRapidos,
} from "#/lib/balas";
import { useColumnas } from "./Cuenta";

export function Periodo({
	filtros,
	sinFecha,
	actualizar,
}: {
	filtros: Filtros;
	// Registros que cumplen los demás filtros pero no tienen la fecha elegida.
	sinFecha: number;
	actualizar: (cambios: Partial<Filtros>) => void;
}) {
	// Solo las fechas que permite su rol; sin ninguna, no hay periodo.
	const permitidas = useColumnas();
	const cols = COLS_PERIODO.filter((c) => permitidas.includes(c));
	if (!cols.length) return null;
	const { per } = filtros;
	const { c: col = cols[0], a: desde = "", b: hasta = "" } = per ?? {};
	// Todos los registros tienen Fecha último ingreso: con "Todo" no hace falta
	// filtrar. Un rol sin esa fecha empieza sin ninguna elegida.
	const [inicial] = COLS_PERIODO;
	const sinElegir = !per && cols[0] !== inicial;

	const guardar = (c: (typeof cols)[number], a: string, b: string) => {
		const [x, z] = a && b && a > b ? [b, a] : [a, b];
		actualizar({
			per:
				x || z || c !== inicial
					? { c, ...(x ? { a: x } : {}), ...(z ? { b: z } : {}) }
					: undefined,
		});
	};

	return (
		<section className="pe" aria-label="Periodo">
			<select
				className="pe-col"
				aria-label="Fecha del periodo"
				value={sinElegir ? "" : col}
				// Cambiar de fecha conserva el atajo o el rango elegido.
				onChange={(e) => {
					const c = cols.find((x) => x === e.target.value);
					if (c) guardar(c, desde, hasta);
				}}
			>
				{sinElegir ? <option value="">Elegir fecha</option> : null}
				{cols.map((c) => (
					<option key={c} value={c}>
						{lbl(c)}
					</option>
				))}
			</select>
			<div className="pe-atajos">
				{periodosRapidos().map(([t, a, b]) => {
					const on = a === desde && b === hasta;
					return (
						<button
							key={t}
							type="button"
							className={`rp-pill${on ? " on" : ""}`}
							aria-pressed={on}
							onClick={() => {
								if (!on) guardar(col, a, b);
							}}
						>
							{t}
						</button>
					);
				})}
			</div>
			<span className="pe-rango">
				<Fecha
					val={desde}
					nombre={`${lbl(col)}: desde`}
					onCambio={(v) => guardar(col, v, hasta)}
				/>
				<span>a</span>
				<Fecha
					val={hasta}
					nombre={`${lbl(col)}: hasta`}
					onCambio={(v) => guardar(col, desde, v)}
				/>
			</span>
			{per && sinFecha ? (
				<p className="pe-nota">
					{sinFecha === 1
						? "1 registro no tiene esta fecha y no se muestra."
						: `${fmt(sinFecha)} registros no tienen esta fecha y no se muestran.`}
				</p>
			) : null}
		</section>
	);
}

// Mientras se escribe manda el campo (una fecha a medias no se borra ni se
// aplica); al salir de él, o al elegir un atajo, muestra lo que está filtrado.
function Fecha({
	val,
	nombre,
	onCambio,
}: {
	val: string;
	nombre: string;
	onCambio: (v: string) => void;
}) {
	const campo = useRef<HTMLInputElement>(null);
	useEffect(() => {
		const i = campo.current;
		if (i && i !== document.activeElement) i.value = val;
	}, [val]);
	return (
		<input
			ref={campo}
			type="date"
			min="2000-01-01"
			max="2099-12-31"
			defaultValue={val}
			aria-label={nombre}
			onChange={(e) => {
				const i = e.currentTarget;
				if (i.validity.valid && i.value !== val) onCambio(i.value);
			}}
			onBlur={(e) => {
				e.currentTarget.value = val;
			}}
		/>
	);
}
