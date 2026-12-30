// Cuenta y usuarios: lo que comparten el navegador y el servidor (roles,
// validaciones de los formularios y mensajes). Sin acceso a la base.

import { z } from "zod";
import {
	COLS_CON_PERMISO,
	type Col,
	esPredeterminado,
	type Filtros,
	type FiltrosTareas,
	filtrosPredeterminados,
	lbl,
	sinColsOcultas,
	tareasPorDefecto,
} from "./balas";
import { Permiso } from "./constants";

// Roles base, que no se renombran ni se eliminan. root: la cuenta maestra (usuario
// "admin"), una sola, creada por script; nadie más puede editarla. admin: puede
// todo. lector: lo que se marque en la pantalla Usuarios, como los roles que se
// crean ahí (tabla `roles`, con un uuid por id).
export const ROLES_BASE = ["root", "admin", "lector"] as const;
export const esRolBase = (rol: string) =>
	(ROLES_BASE as readonly string[]).includes(rol);

// root también puede todo lo de admin.
export const esAdmin = (rol: string) => rol === "admin" || rol === "root";
export const ESTADOS_USUARIO = ["activo", "bloqueado"] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

// Las pestañas de la reportería, en el orden del encabezado. Son también los
// permisos "Ver la pestaña" de la pantalla Usuarios. Los nombres los cambió el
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
// Cuáles hay está en `Permiso` (src/lib/constants.ts); aquí, sus nombres, sus
// grupos en la pantalla y las reglas. Sin fila guardada en permisos_rol ni en
// permisos_usuario, el permiso se tiene, así que uno nuevo no le quita nada a
// nadie; los de administración, al revés: sin fila no se tienen.

export const IDS_PERMISO = Object.values(Permiso);

type FechaCol = Extract<Col, `fecha_${string}`>;
const permisoFecha = (c: FechaCol): Permiso => `fecha:${c}`;
// El permiso de una columna que lo pide (COLS_CON_PERMISO).
const permisoColumna = (c: Col): Permiso =>
	c === "tareas" ? Permiso.DATOS_TAREAS : permisoFecha(c as FechaCol);

// Los de las fechas se llaman como su columna. Si falta alguno, no compila.
const NOMBRE_PERMISO: Record<Exclude<Permiso, `fecha:${string}`>, string> = {
	[Permiso.SOLICITUDES_VER]: "Ver la pestaña",
	[Permiso.SOLICITUDES_BUSCADOR]: "Buscador",
	[Permiso.SOLICITUDES_PERIODO]: "Periodo",
	[Permiso.SOLICITUDES_ESTADOS]: "Estados en flechas",
	[Permiso.SOLICITUDES_FILTROS]: "Barra de filtros",
	[Permiso.SOLICITUDES_COLUMNAS]: "Columnas visibles",
	[Permiso.SOLICITUDES_EXCEL]: "Descargar Excel",
	[Permiso.RESUMEN_VER]: "Ver la pestaña",
	[Permiso.RESUMEN_FILTROS]: "Barra de filtros",
	[Permiso.RESUMEN_EXCEL]: "Descargar Excel",
	[Permiso.REPORTES_VER]: "Ver la pestaña",
	[Permiso.REPORTES_PRODUCCION]: "Reportes Producción",
	[Permiso.REPORTES_INICIATIVAS]: "Reporte iniciativas",
	[Permiso.REPORTES_PENDIENTES]: "Reporte tareas pendientes",
	[Permiso.REPORTES_PRIORIZADOS]: "Requerimientos priorizados",
	[Permiso.REPORTES_CREAR]: "Crear y guardar reportes",
	[Permiso.REPORTES_FILTROS]: "Barra de filtros",
	[Permiso.REPORTES_COLUMNAS]: "Columnas visibles",
	[Permiso.REPORTES_EXCEL]: "Descargar Excel",
	[Permiso.TAREAS_VER]: "Ver la pestaña",
	[Permiso.TAREAS_BUSCADOR]: "Buscador y vistas",
	[Permiso.TAREAS_FILTROS]: "Barra de filtros",
	[Permiso.TAREAS_COLUMNAS]: "Columnas visibles",
	[Permiso.TAREAS_EXCEL]: "Descargar Excel",
	[Permiso.GLOSARIO_VER]: "Ver la pestaña",
	[Permiso.GLOSARIO_BUSCADOR]: "Buscador",
	[Permiso.DATOS_FICHA]: "Ficha de la solicitud",
	[Permiso.DATOS_TAREAS]: "Tareas de cada solicitud",
	[Permiso.ARCHIVO_CARGAR]: "Cargar Archivo",
	[Permiso.USUARIOS_EDITAR]: "Crear y editar usuarios",
	[Permiso.CONTRASENAS_RESETEAR]: "Resetear contraseñas",
	[Permiso.ROLES_EDITAR]: "Roles y permisos",
};
const nombrePermiso = (p: Permiso): string =>
	p in NOMBRE_PERMISO
		? NOMBRE_PERMISO[p as keyof typeof NOMBRE_PERMISO]
		: lbl(p.slice("fecha:".length));

// Con cualquiera de estos se abre la pantalla Usuarios.
export const GESTION: readonly Permiso[] = [
	Permiso.USUARIOS_EDITAR,
	Permiso.CONTRASENAS_RESETEAR,
	Permiso.ROLES_EDITAR,
];

// Los que tienen varias pestañas, por pestaña.
export const PERMISO_FILTROS = {
	detalle: Permiso.SOLICITUDES_FILTROS,
	resumen: Permiso.RESUMEN_FILTROS,
	constructor: Permiso.REPORTES_FILTROS,
	tareas: Permiso.TAREAS_FILTROS,
} as const;
export const PERMISO_EXCEL = {
	detalle: Permiso.SOLICITUDES_EXCEL,
	resumen: Permiso.RESUMEN_EXCEL,
	constructor: Permiso.REPORTES_EXCEL,
	tareas: Permiso.TAREAS_EXCEL,
} as const;

// Los predeterminados de Reportes, en el orden del menú, y su permiso.
export const REPORTES = [
	"produccion",
	"iniciativas",
	"pendientes",
	"priorizados",
] as const;
export type Reporte = (typeof REPORTES)[number];
export const PERMISO_REPORTE: Record<Reporte, Permiso> = {
	produccion: Permiso.REPORTES_PRODUCCION,
	iniciativas: Permiso.REPORTES_INICIATIVAS,
	pendientes: Permiso.REPORTES_PENDIENTES,
	priorizados: Permiso.REPORTES_PRIORIZADOS,
};

export type GrupoPermisos = {
	id: Pestana | "datos" | "admin";
	t: string;
	permisos: { id: Permiso; t: string }[];
};
const grupo = (
	id: GrupoPermisos["id"],
	t: string,
	es: (p: Permiso) => boolean,
): GrupoPermisos => ({
	id,
	t,
	permisos: IDS_PERMISO.filter(es).map((p) => ({ id: p, t: nombrePermiso(p) })),
});
const esAdministracion = (p: Permiso) => p.startsWith("admin:");
export const GRUPOS_PERMISO: GrupoPermisos[] = [
	...PESTANAS.map(({ id, t }) =>
		grupo(id, t, (p) => p === id || p.startsWith(`${id}:`)),
	),
	grupo(
		"datos",
		"Datos de las solicitudes",
		(p) => p.startsWith("datos:") || p.startsWith("fecha:"),
	),
	grupo("admin", "Administración", esAdministracion),
];

type Tiene = (permiso: Permiso) => boolean;

// Si lo tiene: según su copia (`propios`) si está personalizado, y si no según lo
// guardado para su rol (`delRol`).
export function tienePermiso(
	delRol: PermisosGuardados,
	propios: PermisosGuardados = [],
): Tiene {
	const suyos = new Map(propios.map((p) => [p.permiso, p.permitido]));
	const rol = new Map(delRol.map((p) => [p.permiso, p.permitido]));
	return (permiso) =>
		suyos.get(permiso) ?? rol.get(permiso) ?? !esAdministracion(permiso);
}

// Por qué un permiso marcado no hace nada (depende de otro que no tiene), o
// null si rige.
export function sinEfecto(id: Permiso, tiene: Tiene): string | null {
	const pestana = PESTANAS.find((p) => id.startsWith(`${p.id}:`));
	if (pestana && !tiene(pestana.id)) return `No ve la pestaña ${pestana.t}.`;
	if (id === Permiso.REPORTES_PENDIENTES && !tiene(Permiso.DATOS_TAREAS))
		return "Necesita Tareas de cada solicitud.";
	if (
		id === Permiso.REPORTES_VER &&
		!REPORTES.some(
			(r) =>
				tiene(PERMISO_REPORTE[r]) &&
				(r !== "pendientes" || tiene(Permiso.DATOS_TAREAS)),
		)
	)
		return "Necesita al menos un reporte marcado.";
	return null;
}

// Los permisos que rigen: los que tiene y no dependen de otro que le falta.
export function permisosVigentes(tiene: Tiene): Permiso[] {
	const rige = (id: Permiso) => tiene(id) && !sinEfecto(id, tiene);
	const reportes = rige(Permiso.REPORTES_VER);
	return IDS_PERMISO.filter(
		(id) => rige(id) && (reportes || !id.startsWith(Permiso.REPORTES_VER)),
	);
}

export type Permisos = {
	// Los que rigen para esa persona.
	permisos: Permiso[];
	// Lo mismo, por pestañas que puede abrir y por columnas con permiso (fechas y
	// Tareas) que ve.
	pestanas: Pestana[];
	columnas: Col[];
};

// Lo que ve cada uno: el administrador (y la cuenta maestra) siempre todo; los
// demás, lo que se marque para su rol o para esa persona.
export function permisosDe(
	rol: string,
	delRol: PermisosGuardados = [],
	propios: PermisosGuardados = [],
): Permisos {
	const permisos = permisosVigentes(
		esAdmin(rol) ? () => true : tienePermiso(delRol, propios),
	);
	return {
		permisos,
		pestanas: IDS_PESTANA.filter((p) => permisos.includes(p)),
		columnas: COLS_CON_PERMISO.filter((c) =>
			permisos.includes(permisoColumna(c)),
		),
	};
}

// Si `yo` tiene todo lo que tiene `otro`. Quien gestiona no puede dar un permiso
// que no tiene ni tocar a alguien (o un rol) que puede más: si no, con "Crear y
// editar usuarios" bastaría para hacerse administrador.
export const cubre = (yo: Permisos, otro: Permisos) =>
	otro.permisos.every((p) => yo.permisos.includes(p));

// Permisos guardados de un rol o de un usuario personalizado. Los del usuario son
// una copia completa del catálogo que su rol ya no cambia; vacía = sigue a su rol
// (es el "permissions_default" que pidió el dueño, 2026-12-29, sin una columna
// aparte que pueda contradecirla). Un permiso agregado al catálogo después de la
// copia sigue al rol.
// Lista y Map, nunca un objeto por clave: hay un permiso que se llama
// "constructor" (Reportes) y {}["constructor"] existe siempre.
export type PermisosGuardados = { permiso: string; permitido: boolean }[];

export const MIN_PESTANAS = "Tiene que ver al menos una pestaña.";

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
	const puede = (p: Permiso) => u.permisos.includes(p);
	const f = { ...pedido };
	if (desde === "detalle") {
		if (!puede(Permiso.SOLICITUDES_BUSCADOR)) f.q = "";
		if (!puede(Permiso.SOLICITUDES_PERIODO)) f.per = undefined;
		// Las flechas y el panel comparten el filtro Estado.
		if (!puede(Permiso.SOLICITUDES_FILTROS))
			f.colf =
				puede(Permiso.SOLICITUDES_ESTADOS) && f.colf.estado
					? { estado: f.colf.estado }
					: {};
	} else if (!puede(PERMISO_FILTROS[desde])) {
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
		...(u.permisos.includes(Permiso.TAREAS_BUSCADOR) ? {} : { tv, tq }),
		...(u.permisos.includes(Permiso.TAREAS_FILTROS) ? {} : panel),
	};
}

// Si no puede abrir ese reporte, el primero que sí; null si puede. (Sin ninguno
// no ve la pestaña: ver sinEfecto.)
export function otroReporte(
	rep: string | undefined,
	u: Permisos,
): Reporte | null {
	const puede = (r: Reporte) => u.permisos.includes(PERMISO_REPORTE[r]);
	const pedido = REPORTES.find((r) => r === rep) ?? "produccion";
	const abre = esPredeterminado(rep)
		? puede(pedido)
		: u.permisos.includes(Permiso.REPORTES_CREAR);
	if (abre) return null;
	return REPORTES.find(puede) ?? null;
}

const rolId = z.string().min(1, "Elige un rol.").max(60);

// Cambios de los permisos de un rol: solo los que se tocaron, para no pisar lo
// que otra persona cambió mientras tanto.
export const cambiosPermisosSchema = z.object({
	rol: rolId,
	cambios: z
		.array(z.object({ permiso: z.enum(Permiso), permitido: z.boolean() }))
		.min(1)
		.max(IDS_PERMISO.length),
});

const nombreRol = z
	.string()
	.trim()
	.min(1, "Escribe el nombre del rol.")
	.max(40, "El nombre es demasiado largo.");
// Un rol nuevo empieza con una copia de los permisos de otro (`desde`).
export const rolNuevoSchema = z.object({ nombre: nombreRol, desde: rolId });
export const rolNombreSchema = z.object({ id: rolId, nombre: nombreRol });
export const rolIdSchema = z.object({ id: rolId });

// Permisos de un usuario: `null` para seguir a su rol, o la copia completa (los
// que tiene; los demás del catálogo quedan en no).
export const permisosUsuarioSchema = z.object({
	id: z.uuid(),
	permitidos: z.array(z.enum(Permiso)).max(IDS_PERMISO.length).nullable(),
});

// Una copia completa de permisos: todo el catálogo, con sí o no.
export const copiaPermisos = (
	permitidos: Iterable<Permiso>,
): PermisosGuardados => {
	const si = new Set<Permiso>(permitidos);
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
	rol: string;
	rolNombre: string;
	// En la vista previa: es otra persona la que mira con sus permisos.
	vista?: boolean;
} & Permisos;

// La primera pestaña que puede abrir (adonde va si entra a una que no).
export const inicioDe = (pestanas: readonly Pestana[]) =>
	PESTANAS.find((p) => pestanas.includes(p.id))?.to ?? "/perfil";

export const SIN_PERMISO =
	"Tu usuario no tiene permiso para esto. Pídeselo a un administrador.";
export const SIN_FUNCION = "Tu usuario no tiene permiso para esto.";
export const EN_VISTA = "En la vista previa no se guarda ni se cambia nada.";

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
	rol: rolId,
});
