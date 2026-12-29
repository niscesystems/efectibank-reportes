// Cuenta y usuarios: lo que comparten el navegador y el servidor (roles,
// validaciones de los formularios y mensajes). Sin acceso a la base.

import { z } from "zod";
import { type Col, FECHAS_COLS } from "./balas";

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

// "Fechas en el reporte": las columnas de fecha de Detalle y Constructor. En
// permisos_rol cada una va como "fecha:<columna>" (fecha:fecha_produccion).
export const FECHAS_PERMISO = FECHAS_COLS as [Col, ...Col[]];
export const permisoFecha = (c: string) => `fecha:${c}`;

// Lo que ve cada rol: el administrador (y la cuenta maestra) siempre todo; el
// lector, lo que marque un administrador. Un permiso sin fila guardada se tiene.
// `ocultas`: los permisos guardados como no permitidos ("tareas", "fecha:…").
// `propios`: los del usuario (permisos_usuario), que mandan sobre los del rol,
// para quitar o para dar.
export function permisosDe(
	rol: Rol,
	ocultas: readonly string[] = [],
	propios: PermisosPropios = [],
): { pestanas: Pestana[]; fechas: Col[] } {
	if (esAdmin(rol))
		return { pestanas: [...IDS_PESTANA], fechas: [...FECHAS_PERMISO] };
	const suyos = mapaPropios(propios);
	const tiene = (permiso: string) =>
		suyos.get(permiso) ?? !ocultas.includes(permiso);
	return {
		pestanas: IDS_PESTANA.filter((p) => tiene(p)),
		fechas: FECHAS_PERMISO.filter((c) => tiene(permisoFecha(c))),
	};
}

// Los permisos propios de un usuario. Lista y Map, nunca un objeto por clave:
// hay un permiso que se llama "constructor" (Reportes) y {}["constructor"]
// existe siempre.
export type PermisosPropios = { permiso: string; permitido: boolean }[];
export const mapaPropios = (propios: PermisosPropios) =>
	new Map(propios.map((p) => [p.permiso, p.permitido]));

// Las fechas pueden quedar en cero: entonces no ve ninguna.
export type Permisos = { pestanas: Pestana[]; fechas: Col[] };

export const MIN_PESTANAS = "El lector tiene que ver al menos una pestaña.";

// Lo que se puede cambiar del lector: sus pestañas y "fecha:<columna>".
const IDS_PERMISO = [...IDS_PESTANA, ...FECHAS_PERMISO.map(permisoFecha)] as [
	string,
	...string[],
];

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

// Permisos de un usuario: `null` quita el propio y vuelve a regir el del rol.
export const permisosUsuarioSchema = z.object({
	id: z.uuid(),
	cambios: z
		.array(
			z.object({
				permiso: z.enum(IDS_PERMISO),
				permitido: z.boolean().nullable(),
			}),
		)
		.min(1)
		.max(IDS_PERMISO.length),
});

export type Usuario = {
	id: string;
	nombre: string;
	apellido: string;
	usuario: string | null;
	email: string | null;
	rol: Rol;
	// Pestañas que puede abrir y columnas de fecha que ve (todo para un
	// administrador).
	pestanas: Pestana[];
	fechas: Col[];
};

// La primera pestaña que puede abrir (adonde va si entra a una que no).
export const inicioDe = (pestanas: readonly Pestana[]) =>
	PESTANAS.find((p) => pestanas.includes(p.id))?.to ?? "/perfil";

export const SIN_PERMISO =
	"Tu usuario es de lectura: esto lo puede hacer un administrador.";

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
