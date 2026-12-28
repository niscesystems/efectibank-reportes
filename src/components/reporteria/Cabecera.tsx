// Cabecera que se contrae a una sola línea con una flecha, para dejar más
// espacio a la tabla (a pedido del dueño, 2026-12-28). Vale para todas las
// pestañas, Mi perfil y Usuarios, y cada navegador recuerda cómo quedó. El
// diseño contraído está en reporteria-app.css.

import { ScriptOnce } from "@tanstack/react-router";
import { useLayoutEffect, useSyncExternalStore } from "react";

// "0" = contraída, como en bp-filtros.
const CLAVE = "bp-cabecera";
// El estado es esta clase en <html>, no un estado de React: así ya está puesta
// antes de dibujar la página y al recargar no se ve la cabecera completa por un
// instante.
const CLASE = "cab-min";

// Deja la cabecera como quedó la última vez. Va al inicio del <body>
// (__root.tsx): el guion corre antes de que se dibuje la página que llega del
// servidor, y el efecto hace lo mismo si React tiene que volver a crearla, porque
// entonces le quita la clase al <html>.
export function RecordarCabecera() {
	useLayoutEffect(() => {
		try {
			if (localStorage.getItem(CLAVE) === "0")
				document.documentElement.classList.add(CLASE);
		} catch {
			/* sin almacenamiento */
		}
	}, []);
	return (
		<ScriptOnce>{`try{if(localStorage.getItem("${CLAVE}")==="0")document.documentElement.classList.add("${CLASE}")}catch{}`}</ScriptOnce>
	);
}

const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
	oyentes.add(f);
	return () => {
		oyentes.delete(f);
	};
};

export const useCabeceraContraida = () =>
	useSyncExternalStore(
		suscribir,
		() => document.documentElement.classList.contains(CLASE),
		() => false,
	);

function alternar() {
	const contraida = document.documentElement.classList.toggle(CLASE);
	try {
		localStorage.setItem(CLAVE, contraida ? "0" : "1");
	} catch {
		/* sin almacenamiento */
	}
	for (const f of oyentes) f();
}

// La flecha: hacia arriba contrae, hacia abajo muestra la cabecera completa.
export function BotonCabecera() {
	const contraida = useCabeceraContraida();
	const texto = contraida ? "Mostrar la cabecera" : "Contraer la cabecera";
	return (
		<button
			type="button"
			className="cab-tg"
			aria-controls="encabezado"
			aria-expanded={!contraida}
			aria-label={texto}
			title={texto}
			onClick={alternar}
		>
			<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
				<path
					d="m3.5 6 4.5 4.5L12.5 6"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.8"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			</svg>
		</button>
	);
}
