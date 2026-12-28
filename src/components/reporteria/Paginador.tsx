// Páginas de la tabla de Solicitudes, Vista Gerencia y Reportes (a pedido del
// dueño, 2026-12-28; el original solo mostraba las primeras 300 filas). El
// servidor manda una página por vez; la elegida va en el parámetro pag de la URL.

import type { RefObject } from "react";
import { fmt } from "#/lib/balas";
import { type Detalle, LIMITE } from "#/server/balas";

type Datos = Pick<Detalle, "filtradas" | "pagina" | "filas">;

// "Mostrando 301 a 600 de 1,134 registros", para el texto sobre la tabla.
export function textoConteo({ filtradas: n, pagina, filas }: Datos) {
	if (n <= LIMITE) return `Mostrando ${fmt(n)} de ${fmt(n)} registros`;
	const desde = (pagina - 1) * LIMITE + 1;
	return `Mostrando ${fmt(desde)} a ${fmt(desde + filas.length - 1)} de ${fmt(n)} registros (el Excel descarga todos)`;
}

export function Paginador({
	datos,
	tabla,
	irA,
}: {
	datos: Datos;
	tabla: RefObject<HTMLDivElement | null>;
	irA: (pag: number | undefined) => void;
}) {
	const total = Math.ceil(datos.filtradas / LIMITE);
	if (total <= 1) return null;
	const { pagina } = datos;
	const ir = (p: number) => {
		if (p < 1 || p > total || p === pagina) return;
		// La página nueva se lee desde su primera fila.
		tabla.current?.scrollTo({ top: 0 });
		irA(p === 1 ? undefined : p);
	};
	// Con aria-disabled el botón conserva el foco al llegar a la última página.
	const extremo = (t: string, p: number) => (
		<button
			type="button"
			className="rp-pill"
			aria-disabled={p < 1 || p > total}
			onClick={() => ir(p)}
		>
			{t}
		</button>
	);
	return (
		<nav className="pg" aria-label="Páginas de la tabla">
			{extremo("Anterior", pagina - 1)}
			{Array.from({ length: total }, (_, i) => i + 1).map((p) => (
				<button
					key={p}
					type="button"
					className={`rp-pill${p === pagina ? " on" : ""}`}
					aria-label={`Página ${p} de ${total}`}
					aria-current={p === pagina ? "page" : undefined}
					onClick={() => ir(p)}
				>
					{p}
				</button>
			))}
			{extremo("Siguiente", pagina + 1)}
		</nav>
	);
}
