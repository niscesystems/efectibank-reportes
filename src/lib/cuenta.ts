// Cuenta y usuarios: lo que comparten el navegador y el servidor (roles,
// validaciones de los formularios y mensajes). Sin acceso a la base.

import { z } from "zod";
import {
	COLS_CON_PERMISO,
	type Col,
	esPredeterminado,
	FECHAS_COLS,
	type Filtros,
	type FiltrosTareas,
	filtrosPredeterminados,
	lbl,
	sinColsOcultas,
	tareasPorDefecto,
} from "./balas";

// root: la cuenta maestra (usuario "admin"), una sola, creada por script.
// Gestiona a todos y nadie más puede editarla. admin: ve todo, carga el Excel y
// gestiona lectores y administradores. lector: solo lee.
export const ROLES = ["root", "admin", "lector"] as const;
export type Rol = (typeof ROLES)[number];
// Los que se pueden asignar desde la pantalla Usuarios.
export const ROLES_ASIGNABLES = ["admin", "lector"] as const;

// root también puede todo lo de admin.
export const esAdmin = (rol: Rol) => rol === "admin" || rol === "root";
export const ESTADOS_USUARIO = ["activo", "bloqueado"] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
	root: "Cuenta maestra",
	admin: "Administrador",
	lector: "Lector",
};

// Las pestañas de la reportería, en el orden del encabezado. Son también los
// permisos "Pestañas que ve" de la pantalla Usuarios. Los nombres los cambió el
// dueño el 2026-12-24 (en el original: Detalle de solicitudes, Resumen
// ejecutivo, Constructor de Reportes y Tareas Solicitudes); los id y las rutas
// no cambian, porque los usan permisos_rol y los enlaces guardados.
export const PESTANAS = [
	{ id: "detalle", to: "/", t: "Solicitudes" },
	{ id: "resumen", to: "/resumen", t: "Resumen" },
	{ id: "constructor", to: "/constructor", t: "Reportes" },
	{ id: "tareas", to: "/tareas", t: "Tareas" },
	{ id: "glosario", to: "/glosario", t: "Glosario" },
] as const;
export type Pestana = (typeof PESTANAS)[number]["id"];
export const IDS_PESTANA = PESTANAS.map((p) => p.id) as [Pestana, ...Pestana[]];

// --- Permisos -------------------------------------------------------------------
// El catálogo: cada pestaña con sus funciones, y los datos de las solicitudes.
// Se guardan por su id (en permisos_rol y permisos_usuario): "detalle" es ver la
// pestaña, "detalle:excel" una función suya, "datos:ficha" un dato y
// "fecha:<columna>" una fecha. Sin fila guardada, el permiso se tiene, así que
// uno nuevo no le quita nada a nadie.

const FUNCIONES = {
	detalle: [
		["buscador", "Buscador"],
		["periodo", "Periodo"],
		["estados", "Estados en flechas"],
		["filtros", "Barra de filtros"],
		["columnas", "Columnas visibles"],
		["excel", "Descargar Excel"],
	],
	resumen: [
		["filtros", "Barra de filtros"],
		["excel", "Descargar Excel"],
	],
	constructor: [
		["produccion", "Reportes Producción"],
		["iniciativas", "Reporte iniciativas"],
		["pendientes", "Reporte tareas pendientes"],
		["priorizados", "Requerimientos priorizados"],
		["crear", "Crear y guardar reportes"],
		["filtros", "Barra de filtros"],
		["columnas", "Columnas visibles"],
		["excel", "Descargar Excel"],
	],
	tareas: [
		["buscador", "Buscador y vistas"],
		["filtros", "Barra de filtros"],
		["excel", "Descargar Excel"],
	],
	glosario: [["buscador", "Buscador"]],
} as const satisfies Record<Pestana, readonly (readonly [string, string])[]>;

const DATOS = [
	["datos:ficha", "Ficha de la solicitud"],
	["datos:tareas", "Tareas de cada solicitud"],
] as const;

export type Funcion =
	| {
			[P in Pestana]: `${P}:${(typeof FUNCIONES)[P][number][0]}`;
	  }[Pestana]
	| (typeof DATOS)[number][0];

export const permisoFecha = (c: string) => `fecha:${c}`;

// Los predeterminados de Reportes, en el orden del menú.
export const REPORTES = [
	"produccion",
	"iniciativas",
	"pendientes",
	"priorizados",
] as const;
export type Reporte = (typeof REPORTES)[number];

export type GrupoPermisos = {
	id: Pestana | "datos";
	t: string;
	permisos: { id: string; t: string }[];
};
export const GRUPOS_PERMISO: GrupoPermisos[] = [
	...PESTANAS.map((p) => ({
		id: p.id,
		t: p.t,
		permisos: [
			{ id: p.id as string, t: "Ver la pestaña" },
			...FUNCIONES[p.id].map(([k, t]) => ({ id: `${p.id}:${k}`, t })),
		],
	})),
	{
		id: "datos",
		t: "Datos de las solicitudes",
		permisos: [
			...DATOS.map(([id, t]) => ({ id, t })),
			...FECHAS_COLS.map((c) => ({ id: permisoFecha(c), t: lbl(c) })),
		],
	},
];
export const IDS_PERMISO = GRUPOS_PERMISO.flatMap((g) =>
	g.permisos.map((p) => p.id),
) as [string, ...string[]];

type Tiene = (permiso: string) => boolean;

// Si lo tiene: según su copia (`propios`) si está personalizado, y si no según su
// rol (`ocultas`: los guardados como no permitidos).
export function tienePermiso(
	ocultas: readonly string[],
	propios: PermisosPropios = [],
): Tiene {
	const suyos = mapaPropios(propios);
	const fuera = new Set(ocultas);
	return (permiso) => suyos.get(permiso) ?? !fuera.has(permiso);
}

// Por qué un permiso marcado no hace nada (depende de otro que no tiene), o
// null si rige.
export function sinEfecto(id: string, tiene: Tiene): string | null {
	const pestana = PESTANAS.find((p) => id.startsWith(`${p.id}:`));
	if (pestana && !tiene(pestana.id)) return `No ve la pestaña ${pestana.t}.`;
	if (id === "constructor:pendientes" && !tiene("datos:tareas"))
		return "Necesita Tareas de cada solicitud.";
	if (
		id === "constructor" &&
		!REPORTES.some((r) => {
			const f = `constructor:${r}`;
			return tiene(f) && (r !== "pendientes" || tiene("datos:tareas"));
		})
	)
		return "Necesita al menos un reporte marcado.";
	return null;
}

// Los permisos que rigen: los que tiene y no dependen de otro que le falta.
export function permisosVigentes(tiene: Tiene): string[] {
	const rige = (id: string) => tiene(id) && !sinEfecto(id, tiene);
	const reportes = rige("constructor");
	return IDS_PERMISO.filter(
		(id) => rige(id) && (reportes || !id.startsWith("constructor")),
	);
}

export type Permisos = {
	// Pestañas que puede abrir.
	pestanas: Pestana[];
	// De las columnas con permiso (fechas y Tareas), las que ve.
	columnas: Col[];
	// Lo que puede usar dentro de las pestañas.
	funciones: Funcion[];
};

// Lo que ve cada uno: el administrador (y la cuenta maestra) siempre todo; el
// lector, lo que marque un administrador para su rol o para él.
export function permisosDe(
	rol: Rol,
	ocultas: readonly string[] = [],
	propios: PermisosPropios = [],
): Permisos {
	const ids = new Set(
		permisosVigentes(
			esAdmin(rol) ? () => true : tienePermiso(ocultas, propios),
		),
	);
	return {
		pestanas: IDS_PESTANA.filter((p) => ids.has(p)),
		columnas: COLS_CON_PERMISO.filter((c) =>
			ids.has(c === "tareas" ? "datos:tareas" : permisoFecha(c)),
		),
		funciones: [...ids].filter(
			(id): id is Funcion => id.includes(":") && !id.startsWith("fecha:"),
		),
	};
}

// Los permisos personalizados de un usuario: una copia completa del catálogo que
// su rol ya no cambia. Vacía = sigue a su rol (es el "permissions_default" que
// pidió el dueño, 2026-12-29, sin una columna aparte que pueda contradecirla).
// Un permiso agregado al catálogo después de la copia sigue al rol.
// Lista y Map, nunca un objeto por clave: hay un permiso que se llama
// "constructor" (Reportes) y {}["constructor"] existe siempre.
export type PermisosPropios = { permiso: string; permitido: boolean }[];
export const mapaPropios = (propios: PermisosPropios) =>
	new Map(propios.map((p) => [p.permiso, p.permitido]));

export const MIN_PESTANAS = "El lector tiene que ver al menos una pestaña.";

// --- Lo que se aplica de la URL según los permisos ---------------------------------
// Un filtro que la persona no puede ver ni quitar no se aplica, venga de otra
// pestaña o escrito a mano en la URL. Lo usan el servidor, que decide, y la web,
// para mostrar lo mismo.

type FiltrosUrl = Pick<Filtros, "q" | "colf" | "ord" | "fechaop" | "per">;

export function filtrosPermitidos<F extends FiltrosUrl>(
	pedido: F,
	desde: "detalle" | "resumen" | "constructor",
	u: Permisos,
	// El reporte abierto, en Reportes.
	rep?: string,
): F {
	const puede = (f: Funcion) => u.funciones.includes(f);
	const f = { ...pedido };
	if (desde === "detalle") {
		if (!puede("detalle:buscador")) f.q = "";
		if (!puede("detalle:periodo")) f.per = undefined;
		// Las flechas y el panel comparten el filtro Estado.
		if (!puede("detalle:filtros"))
			f.colf =
				puede("detalle:estados") && f.colf.estado
					? { estado: f.colf.estado }
					: {};
	} else if (!puede(`${desde}:filtros`)) {
		// Aquí la búsqueda está dentro del panel. Un predeterminado se ve con sus
		// propios filtros; uno guardado, con los que tiene.
		if (desde === "resumen") {
			f.q = "";
			f.colf = {};
		} else if (esPredeterminado(rep)) {
			f.q = "";
			f.fechaop = "o";
			f.colf = filtrosPredeterminados(rep ?? "produccion");
		}
	}
	return sinColsOcultas(f, u.columnas);
}

export function filtrosTareasPermitidos(
	f: FiltrosTareas,
	u: Permisos,
): FiltrosTareas {
	const { tv, tq, tord: _orden, ...panel } = tareasPorDefecto;
	return {
		...f,
		...(u.funciones.includes("tareas:buscador") ? {} : { tv, tq }),
		...(u.funciones.includes("tareas:filtros") ? {} : panel),
	};
}

// Si no puede abrir ese reporte, el primero que sí; null si puede. (Sin ninguno
// no ve la pestaña: ver sinEfecto.)
export function otroReporte(
	rep: string | undefined,
	u: Permisos,
): Reporte | null {
	const puede = (r: Reporte | "crear") =>
		u.funciones.includes(`constructor:${r}`);
	const pedido = REPORTES.find((r) => r === rep) ?? "produccion";
	if (esPredeterminado(rep) ? puede(pedido) : puede("crear")) return null;
	return REPORTES.find(puede) ?? null;
}

// Cambios de "Permisos por rol": solo los permisos que se tocaron (una casilla,
// o las fechas con Todas · Ninguna), para no pisar lo que otro administrador
// cambió mientras tanto.
export const cambiosPermisosSchema = z.object({
	cambios: z
		.array(z.object({ permiso: z.enum(IDS_PERMISO), permitido: z.boolean() }))
		.min(1)
		.max(IDS_PERMISO.length),
});
export type CambioPermiso = z.infer<
	typeof cambiosPermisosSchema
>["cambios"][number];

// Permisos de un usuario: `null` para seguir a su rol, o la copia completa (los
// que tiene; los demás del catálogo quedan en no).
export const permisosUsuarioSchema = z.object({
	id: z.uuid(),
	permitidos: z.array(z.enum(IDS_PERMISO)).max(IDS_PERMISO.length).nullable(),
});

// La copia de permisos de un usuario personalizado: todo el catálogo, con sí o no.
export const copiaPermisos = (
	permitidos: Iterable<string>,
): PermisosPropios => {
	const si = new Set(permitidos);
	return IDS_PERMISO.map((permiso) => ({
		permiso,
		permitido: si.has(permiso),
	}));
};

export type Usuario = {
	id: string;
	nombre: string;
	apellido: string;
	usuario: string | null;
	email: string | null;
	rol: Rol;
} & Permisos;

// La primera pestaña que puede abrir (adonde va si entra a una que no).
export const inicioDe = (pestanas: readonly Pestana[]) =>
	PESTANAS.find((p) => pestanas.includes(p.id))?.to ?? "/perfil";

export const SIN_PERMISO =
	"Tu usuario es de lectura: esto lo puede hacer un administrador.";
export const SIN_FUNCION = "Tu usuario no tiene permiso para esto.";

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email("Escribe un correo válido."));

// Nombre de usuario ("apodo"): con él se entra. Sin "@", así el login sabe si
// le escribieron un usuario o un correo.
export const usuarioNombreSchema = z
	.string()
	.trim()
	.toLowerCase()
	.min(3, "El usuario debe tener al menos 3 caracteres.")
	.max(40, "El usuario es demasiado largo.")
	.regex(
		/^[a-z0-9][a-z0-9._-]*$/,
		"Usa letras sin tilde, números, punto, guion o guion bajo; por ejemplo nestor.castillo.",
	);

// Sugerencia de usuario a partir del nombre: "Néstor Castillo" → nestor.castillo.
export const sugerirUsuario = (nombre: string, apellido: string) =>
	[nombre, apellido]
		.map((t) =>
			(t.trim().split(/\s+/)[0] ?? "")
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "")
				.toLowerCase()
				.replace(/[^a-z0-9]/g, ""),
		)
		.filter(Boolean)
		.join(".");

// Entrar con el usuario o con el correo.
export const credencialesSchema = z.object({
	identificador: z
		.string()
		.trim()
		.toLowerCase()
		.min(1, "Escribe tu usuario o tu correo.")
		.max(200),
	contrasena: z.string().min(1, "Escribe tu contraseña.").max(200),
});

export const cambioSchema = z
	.object({
		actual: z.string().min(1, "Escribe tu contraseña actual.").max(200),
		nueva: z
			.string()
			.min(10, "La contraseña nueva debe tener al menos 10 caracteres.")
			.max(200, "La contraseña nueva es demasiado larga."),
		repetir: z.string(),
	})
	.refine((d) => d.nueva === d.repetir, {
		path: ["repetir"],
		message: "Las dos contraseñas nuevas no coinciden.",
	})
	.refine((d) => d.nueva !== d.actual, {
		path: ["nueva"],
		message: "La contraseña nueva debe ser distinta de la actual.",
	});

const nombre = (que: string) =>
	z
		.string()
		.trim()
		.min(1, `Escribe el ${que}.`)
		.max(60, `El ${que} es demasiado largo.`);

export const usuarioSchema = z.object({
	nombre: nombre("nombre"),
	apellido: nombre("apellido"),
	usuario: usuarioNombreSchema,
	// Opcional: si lo tiene, también puede entrar con él.
	email: z
		.string()
		.nullable()
		.transform((v) => v?.trim() || null)
		.pipe(emailSchema.nullable()),
	rol: z.enum(ROLES_ASIGNABLES),
});
