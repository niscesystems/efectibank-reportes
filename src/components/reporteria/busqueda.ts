// Estado de la URL común a todas las pestañas: filtros (q, colf, fechaop, ord)
// y columnas visibles (cols). Al cambiar de pestaña se conservan.

import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { z } from "zod";
import { type Filtros, filtrosSchema, pagSchema, textoUrl } from "#/lib/balas";

export const busquedaSchema = filtrosSchema.extend({
	cols: z.array(z.string()).optional().catch(undefined),
	// Columnas visibles de Reportes, aparte de las de Solicitudes.
	rcols: z.array(z.string()).optional().catch(undefined),
	// Columnas visibles de Vista Gerencia, la copia de Solicitudes.
	vcols: z.array(z.string()).optional().catch(undefined),
	// Reporte abierto en el Constructor: "produccion", "iniciativas", "pendientes",
	// "priorizados" o "g:<id>".
	rep: z.string().max(100).optional().catch(undefined),
	// Página de la tabla de Solicitudes, Vista Gerencia o Reportes.
	pag: pagSchema,
	// Solicitud con la ficha abierta (en cualquier pestaña).
	sol: textoUrl(z.string().trim().min(1).max(100)).optional().catch(undefined),
});
export type Busqueda = z.infer<typeof busquedaSchema>;

export const porDefecto: Filtros = { q: "", colf: {}, fechaop: "o", ord: "" };

// Lo que cambia las filas o su orden: la tabla vuelve a la primera página.
const CAMBIAN_FILAS = ["q", "colf", "fechaop", "ord", "rep", "per"];

// Cambia parámetros de la URL sin agregar historial ni mover el scroll.
export function useActualizar<T extends object = Busqueda>() {
	const navigate = useNavigate();
	return useCallback(
		(cambios: Partial<T>) =>
			navigate({
				to: ".",
				search: (prev) => ({
					...prev,
					...(CAMBIAN_FILAS.some((k) => k in cambios)
						? { pag: undefined }
						: {}),
					...cambios,
				}),
				replace: true,
				resetScroll: false,
			}),
		[navigate],
	);
}
