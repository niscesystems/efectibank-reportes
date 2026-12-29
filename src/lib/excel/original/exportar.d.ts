// Tipos de exportar.js copiado de la web original.

export type FuenteLibro = {
	// Solicitudes y Reportes; los otros modos del original ya no
	// se usan (ver ../hojas.ts).
	modo: "detalle";
	nombre: string;
	rows: Record<string, string | number>[];
	cols: string[];
	heads: Record<string, string>;
};

export type EntornoOriginal = {
	bpXlsx: unknown;
	bpFiltroTexto: () => string[];
	bpArchivo: { nombre: string } | null;
	bpFmt: (n: number) => string;
	bpWide: Set<string>;
	bpIso: (d: Date) => string;
};

export declare function crearLibros(
	window: EntornoOriginal,
	dash: { data: (k: string) => { status: string; data?: unknown } },
): { bpLibro: (src: FuenteLibro) => Blob };
