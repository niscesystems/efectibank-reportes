// "Descargar Excel": arma el libro con el código copiado de la web original
// (original/exportar.js y original/xlsx.js) y lo descarga en el navegador.
// Solo se usa en el cliente, con import dinámico desde el botón.

import { fmt, WIDE } from "#/lib/balas";
import { escribirLibro, type LibroVista } from "./hojas";
import { crearLibros, type FuenteLibro } from "./original/exportar.js";
import { bpXlsx } from "./original/xlsx.js";

// "detalle" es la hoja de registros del original; "vista", las de hojas.ts.
export type FuenteExcel = FuenteLibro | LibroVista;

const iso = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Genera el .xlsx y lo descarga. Devuelve el mensaje que muestra el original.
export function descargarLibro(
	src: FuenteExcel,
	ctx: { filtros: string[]; archivo: string | null },
) {
	const { bpLibro } = crearLibros(
		{
			bpXlsx,
			bpFiltroTexto: () => ctx.filtros,
			bpArchivo: ctx.archivo ? { nombre: ctx.archivo } : null,
			bpFmt: fmt,
			bpWide: WIDE,
			bpIso: iso,
		},
		{ data: () => ({ status: "loading" }) },
	);
	const blob =
		src.modo === "vista" ? escribirLibro(src, ctx.filtros) : bpLibro(src);
	const base = src.nombre
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^A-Za-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `${base}_${iso(new Date())}.xlsx`;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	return src.modo === "vista"
		? src.listo
		: `Excel listo: ${fmt(src.rows.length)} registros.`;
}
