// Estado de un registro en las tablas de Detalle y Constructor: el punto de
// color del original y, si la hoja Glosario lo describe, un (i) que abre la
// descripción con un enlace "Ver glosario" (lleva a esa pestaña y lo resalta).
// Es un popover nativo: se cierra con Escape o tocando fuera, y va por encima
// de la tabla sin que su scroll lo recorte.

import { Link } from "@tanstack/react-router";
import { useId, useRef } from "react";
import { alSalirDeReportes, EST_COLOR } from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import { usePuede } from "./Cuenta";
import { sinDefectos } from "./Marco";

export function EstadoConInfo({
	estado,
	descripcion,
}: {
	estado: string;
	descripcion?: string;
}) {
	const id = useId();
	// Sin la pestaña Glosario, la descripción se muestra igual, sin el enlace.
	const verGlosario = usePuede()(Permiso.GLOSARIO_VER);
	const boton = useRef<HTMLButtonElement>(null);
	const caja = useRef<HTMLDivElement>(null);

	// Al abrir, se ubica bajo el (i), sin salirse de la ventana por la derecha.
	const ubicar = (e: React.ToggleEvent<HTMLDivElement>) => {
		const b = boton.current?.getBoundingClientRect();
		const c = caja.current;
		if (e.newState !== "open" || !b || !c) return;
		const ancho = Math.min(280, window.innerWidth - 16);
		c.style.top = `${b.bottom + 6}px`;
		c.style.left = `${Math.max(8, Math.min(b.left - 12, window.innerWidth - ancho - 8))}px`;
	};

	return (
		<span
			className="rp-st"
			style={{ "--c": EST_COLOR[estado] ?? "#a9b6c2" } as React.CSSProperties}
		>
			{estado}
			{descripcion ? (
				<>
					<button
						type="button"
						className="gl-i"
						ref={boton}
						popoverTarget={id}
						aria-label={`Qué significa ${estado}`}
					>
						i
					</button>
					<div
						id={id}
						popover="auto"
						className="gl-pop"
						ref={caja}
						role="tooltip"
						onBeforeToggle={ubicar}
					>
						<b>{estado}</b>
						<p>{descripcion}</p>
						{verGlosario ? (
							<Link
								to="/glosario"
								search={(prev) => ({
									...sinDefectos(alSalirDeReportes(prev)),
									gsel: estado,
								})}
								className="gl-ver"
								onClick={() => caja.current?.hidePopover()}
							>
								Ver glosario
							</Link>
						) : null}
					</div>
				</>
			) : null}
		</span>
	);
}
