// Filtro por estado de Vista Gerencia (a pedido del dueño, 2026-12-28, que eligió
// esta entre tres opciones): el recorrido de una solicitud en flechas, con cuántos
// registros hay en cada estado, y aparte los estados que lo pausan o lo cierran.
// Es el mismo filtro Estado del panel (colf.estado); los números respetan los
// demás filtros, como en el panel.

import { useState } from "react";
import type { Filtros } from "#/lib/balas";
import { fmt } from "#/lib/balas";
import type { Segmento } from "#/server/balas";

// En el orden de la hoja Glosario. "En definición" no se muestra (a pedido del
// dueño); si algún registro lo tuviera, se filtra desde el panel.
const RECORRIDO = [
	"Enviado a Sistemas",
	"Sin Prioridad",
	"Priorizado",
	"Desarrollo",
	"Pruebas QA",
	"Pruebas UAT",
	"Pre-Producción",
	"Producción",
];
const FUERA = ["Devuelto", "Stand By", "Desestimado", "Atendido No Productivo"];
const SIN_ESTADO = "__vacio";
// La hoja lo trae escrito "En deficion".
const OCULTO = /^en defi/i;

const norm = (v: string) => v.trim().toLowerCase();

export function Recorrido({
	segmentos,
	filtros,
	actualizar,
}: {
	segmentos: Segmento[];
	filtros: Filtros;
	actualizar: (cambios: Partial<Filtros>) => void;
}) {
	// En celular "Otros" empieza plegado; en pantallas anchas siempre se ve.
	const [otros, setOtros] = useState(false);
	const items = segmentos.find((s) => s.col === "estado")?.items ?? [];
	const cond = filtros.colf.estado;
	const sel = Array.isArray(cond) ? cond : [];

	const guardar = (estados: string[]) => {
		const { estado: _estado, ...resto } = filtros.colf;
		actualizar({
			colf: estados.length ? { ...resto, estado: estados } : resto,
		});
	};
	const alternar = (k: string) =>
		guardar(sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);

	// Un estado de la lista se muestra aunque hoy no tenga registros (en 0).
	const deLista = (nombre: string) =>
		items.find((i) => norm(i.k) === norm(nombre)) ?? { k: nombre, n: 0 };
	const recorrido = RECORRIDO.map(deLista);
	const conocidos = new Set([...RECORRIDO, ...FUERA].map(norm));
	const fuera = [
		...FUERA.map(deLista),
		// Un estado nuevo del Excel no se pierde: va aquí. "Sin estado" al final.
		...items.filter(
			(i) =>
				i.k !== SIN_ESTADO && !conocidos.has(norm(i.k)) && !OCULTO.test(i.k),
		),
		...items.filter((i) => i.k === SIN_ESTADO),
	];
	// "Todos" marca el recorrido completo, incluida Producción (a pedido del dueño).
	const ruta = recorrido.map((i) => i.k);
	const todos =
		sel.length === ruta.length && ruta.every((k) => sel.includes(k));

	const nFuera = fuera.filter((i) => sel.includes(i.k)).length;

	const boton = ({ k, n }: { k: string; n: number }, clase: string) => (
		<button
			key={k}
			type="button"
			className={clase}
			aria-pressed={sel.includes(k)}
			onClick={() => alternar(k)}
		>
			<span className="rc-e">{k === SIN_ESTADO ? "Sin estado" : k}</span>
			<b>{fmt(n)}</b>
		</button>
	);

	return (
		<section className="rc" aria-label="Filtrar por estado">
			<span className="rc-tit">Estados</span>
			<div className="rc-scroll">
				{/* biome-ignore lint/a11y/useSemanticElements: un fieldset cambia el diseño */}
				<div className="rc-ruta" role="group" aria-label="Recorrido">
					{recorrido.map((i) => boton(i, "rc-paso"))}
				</div>
			</div>
			<div className="rc-fila">
				<button
					type="button"
					className={`rp-pill${todos ? " on" : ""}`}
					aria-pressed={todos}
					title="Marca de una vez los estados desde Enviado a Sistemas hasta Producción"
					onClick={() => guardar(todos ? [] : ruta)}
				>
					Todos
				</button>
				<button
					type="button"
					className="rp-link rc-mas"
					aria-expanded={otros}
					aria-controls="rc-fuera"
					onClick={() => setOtros(!otros)}
				>
					{otros ? "Ocultar otros estados" : "Otros estados"}
					{nFuera ? ` (${nFuera})` : ""}
				</button>
				{/* biome-ignore lint/a11y/useSemanticElements: un fieldset cambia el diseño */}
				<div
					className={`rc-fuera${otros ? "" : " plegado"}`}
					id="rc-fuera"
					role="group"
					aria-labelledby="rc-fuera-t"
				>
					<span id="rc-fuera-t">Otros:</span>
					{fuera.map((i) => boton(i, "rc-est"))}
				</div>
				{sel.length ? (
					<button type="button" className="rp-link" onClick={() => guardar([])}>
						Quitar estados
					</button>
				) : null}
			</div>
		</section>
	);
}
