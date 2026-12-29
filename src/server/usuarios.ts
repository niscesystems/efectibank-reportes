// Gestión de usuarios y roles (pantalla Usuarios). Usuarios, como "Membri del
// team" de ALSI: crear con una contraseña generada que se muestra una sola vez,
// editar, bloquear, cambiar de rol y resetear la contraseña. No se borran: se
// bloquean. Roles: los tres base y los que se crean aquí, con sus permisos.
//
// Cada función pide su permiso de administración, y además nadie puede dar un
// permiso que no tiene ni tocar a quien (o un rol que) puede más: `cubre` en
// src/lib/cuenta.ts. La cuenta maestra (root) solo la edita ella misma, y su rol
// y estado no cambian.

import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaccion } from "#/db";
import {
	permisosRol,
	permisosUsuario,
	roles,
	sesiones,
	usuarios,
} from "#/db/schema";
import { Permiso } from "#/lib/constants";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";
import {
	cambiosPermisosSchema,
	copiaPermisos,
	cubre,
	ESTADOS_USUARIO,
	type EstadoUsuario,
	esAdmin,
	esRolBase,
	GESTION,
	IDS_PERMISO,
	MIN_PESTANAS,
	type PermisosGuardados,
	permisosDe,
	permisosUsuarioSchema,
	rolIdSchema,
	rolNombreSchema,
	rolNuevoSchema,
	tienePermiso,
	type Usuario,
	usuarioSchema,
} from "#/lib/cuenta";
import { conSesion } from "./acceso";

export type FilaUsuario = {
	id: string;
	nombre: string;
	apellido: string;
	usuario: string | null;
	email: string | null;
	rol: string;
	estado: EstadoUsuario;
	creadoEn: string;
	// Sesiones abiertas ahora (navegadores donde entró y no ha salido).
	sesiones: number;
	// Su copia de permisos si está personalizado; vacía si sigue a su rol.
	propios: PermisosGuardados;
};
export type FilaRol = {
	id: string;
	nombre: string;
	// Lo guardado para el rol (lo demás del catálogo va por defecto).
	permisos: PermisosGuardados;
};

export const obtenerGestion = createServerFn({ method: "GET" }).handler(
	async (): Promise<{ usuarios: FilaUsuario[]; roles: FilaRol[] }> =>
		conSesion(GESTION, async (db) => {
			const filas = await db
				.select({
					id: usuarios.id,
					nombre: usuarios.nombre,
					apellido: usuarios.apellido,
					usuario: usuarios.usuario,
					email: usuarios.email,
					rol: usuarios.rol,
					estado: usuarios.estado,
					creadoEn: usuarios.creadoEn,
					// Columnas con su tabla escritas a mano: drizzle las deja sin calificar y
					// dentro de la subconsulta "id" sería el de sesiones.
					sesiones: sql<number>`(select count(*)::int from sesiones s where s.usuario_id = "usuarios"."id" and s.expira_en > now())`,
					propios: sql<PermisosGuardados>`coalesce((select json_agg(json_build_object('permiso', p.permiso, 'permitido', p.permitido)) from permisos_usuario p where p.usuario_id = "usuarios"."id"), '[]'::json)`,
				})
				.from(usuarios)
				.orderBy(asc(usuarios.nombre), asc(usuarios.apellido));
			const lista = await db
				.select({
					id: roles.id,
					nombre: roles.nombre,
					permisos: sql<PermisosGuardados>`coalesce((select json_agg(json_build_object('permiso', p.permiso, 'permitido', p.permitido)) from permisos_rol p where p.rol = "roles"."id"), '[]'::json)`,
				})
				.from(roles)
				// Administrador primero, la cuenta maestra al final y, en medio, Lector y
				// los creados aquí por nombre.
				.orderBy(
					sql`case ${roles.id} when 'admin' then 0 when 'lector' then 1 when 'root' then 3 else 2 end`,
					sql`lower(${roles.nombre})`,
				);
			return {
				usuarios: filas.map((f) => ({
					...f,
					creadoEn: f.creadoEn.toISOString(),
				})),
				roles: lista,
			};
		}),
);

// --- Reglas -----------------------------------------------------------------------

const USUARIO_USADO = "Ya hay alguien con ese nombre de usuario.";
const EMAIL_USADO = "Ya hay un usuario con ese correo.";
const SIN_USUARIO = "Ese usuario ya no existe.";
const SIN_ROL = "Ese rol ya no existe.";
const ROL_MAYOR = "Ese rol tiene permisos que tú no tienes.";
const USUARIO_MAYOR = "Esa persona tiene permisos que tú no tienes.";

const guardadosDelRol = (db: Database | Transaccion, rol: string) =>
	db
		.select({ permiso: permisosRol.permiso, permitido: permisosRol.permitido })
		.from(permisosRol)
		.where(eq(permisosRol.rol, rol));

// Un rol que `yo` puede asignar o cambiar, con sus permisos. Bloquea su fila
// hasta el final de la transacción: nadie lo elimina ni lo cambia en medio.
async function rolGestionable(tx: Transaccion, yo: Usuario, id: string) {
	const [rol] = await tx
		.select({ id: roles.id, nombre: roles.nombre })
		.from(roles)
		.where(eq(roles.id, id))
		.for("update");
	if (!rol) throw new Error(SIN_ROL);
	const permisos = await guardadosDelRol(tx, id);
	if (!cubre(yo, permisosDe(id, permisos))) throw new Error(ROL_MAYOR);
	return { ...rol, permisos };
}

// Un usuario que `yo` puede cambiar. También bloquea su fila.
async function usuarioGestionable(tx: Transaccion, yo: Usuario, id: string) {
	const [u] = await tx
		.select({
			rol: usuarios.rol,
			estado: usuarios.estado,
			usuario: usuarios.usuario,
			email: usuarios.email,
		})
		.from(usuarios)
		.where(eq(usuarios.id, id))
		.for("update");
	if (!u) throw new Error(SIN_USUARIO);
	if (u.rol === "root" && id !== yo.id)
		throw new Error("La cuenta maestra solo se modifica entrando con ella.");
	const propios = await tx
		.select({
			permiso: permisosUsuario.permiso,
			permitido: permisosUsuario.permitido,
		})
		.from(permisosUsuario)
		.where(eq(permisosUsuario.usuarioId, id));
	const delRol = await guardadosDelRol(tx, u.rol);
	if (!cubre(yo, permisosDe(u.rol, delRol, propios)))
		throw new Error(USUARIO_MAYOR);
	return u;
}

// Que el usuario y el correo no los tenga otra cuenta (`id`: la que se edita).
async function revisarDuplicados(
	db: Transaccion,
	valores: { usuario?: string | null; email?: string | null },
	id?: string,
) {
	const { usuario, email } = valores;
	if (!usuario && !email) return;
	const otros = await db
		.select({ usuario: usuarios.usuario, email: usuarios.email })
		.from(usuarios)
		.where(
			and(
				id ? ne(usuarios.id, id) : undefined,
				sql`(${usuarios.usuario} = ${usuario ?? null} or ${usuarios.email} = ${email ?? null})`,
			),
		);
	if (usuario && otros.some((o) => o.usuario === usuario))
		throw new Error(USUARIO_USADO);
	if (otros.length) throw new Error(EMAIL_USADO);
}

// Que siempre quede al menos un administrador activo (la cuenta maestra cuenta).
async function quedaOtroAdmin(tx: Transaccion, id: string) {
	const [r] = await tx
		.select({ n: sql<number>`count(*)::int` })
		.from(usuarios)
		.where(
			and(
				inArray(usuarios.rol, ["admin", "root"]),
				eq(usuarios.estado, "activo"),
				ne(usuarios.id, id),
			),
		);
	return (r?.n ?? 0) > 0;
}

// --- Usuarios ---------------------------------------------------------------------

export const crearUsuario = createServerFn({ method: "POST" })
	.validator(usuarioSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.USUARIOS_EDITAR], async (db, yo) => {
			const contrasena = generarContrasena();
			const contrasenaHash = await hashContrasena(contrasena);
			await db.transaction(async (tx) => {
				if (data.rol === "root") throw new Error(ROL_MAYOR);
				await rolGestionable(tx, yo, data.rol);
				await revisarDuplicados(tx, data);
				const creado = await tx
					.insert(usuarios)
					.values({ ...data, contrasenaHash })
					// Si otra persona lo creó recién, no se pisa.
					.onConflictDoNothing()
					.returning({ id: usuarios.id });
				if (!creado.length) throw new Error(USUARIO_USADO);
			});
			return { contrasena };
		}),
	);

const idSchema = z.object({ id: z.uuid() });

// Cambia solo lo que se manda: sus datos (Editar datos), su rol (moverlo a otro)
// o su estado (Bloquear).
export const actualizarUsuario = createServerFn({ method: "POST" })
	.validator(
		usuarioSchema
			.extend({ estado: z.enum(ESTADOS_USUARIO) })
			.partial()
			.extend(idSchema.shape),
	)
	.handler(async ({ data }) =>
		conSesion([Permiso.USUARIOS_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				const { id, ...datos } = data;
				const antes = await usuarioGestionable(tx, yo, id);
				// A la cuenta maestra no le cambian el rol ni el estado.
				if (antes.rol === "root") {
					delete datos.rol;
					delete datos.estado;
				}
				const rol = datos.rol ?? antes.rol;
				const estado = datos.estado ?? antes.estado;
				const cambiaRol = rol !== antes.rol;
				if (id === yo.id && (cambiaRol || estado !== "activo"))
					throw new Error("No puedes cambiar tu propio rol ni bloquearte.");
				if (cambiaRol) {
					if (rol === "root") throw new Error(ROL_MAYOR);
					await rolGestionable(tx, yo, rol);
				}
				if (
					antes.rol === "admin" &&
					antes.estado === "activo" &&
					(!esAdmin(rol) || estado !== "activo") &&
					!(await quedaOtroAdmin(tx, id))
				)
					throw new Error("Tiene que quedar al menos un administrador activo.");
				await revisarDuplicados(tx, datos, id);
				await tx
					.update(usuarios)
					.set({ ...datos, actualizadoEn: sql`now()` })
					.where(eq(usuarios.id, id));
				// En su nuevo rol empieza con los permisos de ese rol.
				if (cambiaRol)
					await tx
						.delete(permisosUsuario)
						.where(eq(permisosUsuario.usuarioId, id));
				// Bloquear cierra sus sesiones.
				if (estado === "bloqueado")
					await tx.delete(sesiones).where(eq(sesiones.usuarioId, id));
				return { ok: true };
			}),
		),
	);

// Genera una contraseña nueva (se muestra una vez) y cierra sus sesiones.
export const resetearContrasena = createServerFn({ method: "POST" })
	.validator(idSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.CONTRASENAS_RESETEAR], async (db, yo) => {
			if (data.id === yo.id)
				throw new Error("Tu propia contraseña se cambia en Mi perfil.");
			const contrasena = generarContrasena();
			const contrasenaHash = await hashContrasena(contrasena);
			await db.transaction(async (tx) => {
				await usuarioGestionable(tx, yo, data.id);
				await tx
					.update(usuarios)
					.set({ contrasenaHash, actualizadoEn: sql`now()` })
					.where(eq(usuarios.id, data.id));
				await tx.delete(sesiones).where(eq(sesiones.usuarioId, data.id));
			});
			return { contrasena };
		}),
	);

// --- Roles ------------------------------------------------------------------------

// Sin distinguir mayúsculas: "Gerencia" y "gerencia" se confundirían en la lista.
async function revisarNombreRol(tx: Transaccion, nombre: string, id?: string) {
	const [otro] = await tx
		.select({ id: roles.id })
		.from(roles)
		.where(
			and(
				sql`lower(${roles.nombre}) = lower(${nombre})`,
				id ? ne(roles.id, id) : undefined,
			),
		);
	if (otro) throw new Error("Ya hay un rol con ese nombre.");
}

// Un rol nuevo empieza con una copia de los permisos de otro.
export const crearRol = createServerFn({ method: "POST" })
	.validator(rolNuevoSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.ROLES_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				const desde = await rolGestionable(tx, yo, data.desde);
				await revisarNombreRol(tx, data.nombre);
				const id = crypto.randomUUID();
				const creado = await tx
					.insert(roles)
					.values({ id, nombre: data.nombre })
					.onConflictDoNothing()
					.returning({ id: roles.id });
				if (!creado.length) throw new Error("Ya hay un rol con ese nombre.");
				const tiene = esAdmin(desde.id)
					? () => true
					: tienePermiso(desde.permisos);
				await tx.insert(permisosRol).values(
					copiaPermisos(IDS_PERMISO.filter(tiene)).map((p) => ({
						...p,
						rol: id,
					})),
				);
				return { id };
			}),
		),
	);

export const renombrarRol = createServerFn({ method: "POST" })
	.validator(rolNombreSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.ROLES_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				if (esRolBase(data.id))
					throw new Error("Los roles base no cambian de nombre.");
				await rolGestionable(tx, yo, data.id);
				await revisarNombreRol(tx, data.nombre, data.id);
				await tx
					.update(roles)
					.set({ nombre: data.nombre, actualizadoEn: sql`now()` })
					.where(eq(roles.id, data.id));
				return { ok: true };
			}),
		),
	);

// Solo un rol creado aquí y sin personas.
export const eliminarRol = createServerFn({ method: "POST" })
	.validator(rolIdSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.ROLES_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				if (esRolBase(data.id))
					throw new Error("Los roles base no se eliminan.");
				await rolGestionable(tx, yo, data.id);
				const [alguien] = await tx
					.select({ id: usuarios.id })
					.from(usuarios)
					.where(eq(usuarios.rol, data.id))
					.limit(1);
				if (alguien)
					throw new Error("Primero mueve a otro rol a las personas de este.");
				await tx.delete(roles).where(eq(roles.id, data.id));
				return { ok: true };
			}),
		),
	);

// Guarda solo los permisos que cambiaron (no todos: así no se pisa lo que otra
// persona cambió mientras tanto). Rigen desde la siguiente petición de cada uno
// (el servidor los lee con la sesión).
export const guardarPermisos = createServerFn({ method: "POST" })
	.validator(cambiosPermisosSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.ROLES_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				if (esAdmin(data.rol))
					throw new Error("Ese rol siempre tiene todos los permisos.");
				if (data.rol === yo.rol)
					throw new Error("No puedes cambiar los permisos de tu propio rol.");
				await rolGestionable(tx, yo, data.rol);
				// Un permiso repetido en el pedido vale una vez (el último).
				const cambios = new Map(
					data.cambios.map((c) => [c.permiso, c.permitido]),
				);
				await tx
					.insert(permisosRol)
					.values(
						[...cambios].map(([permiso, permitido]) => ({
							rol: data.rol,
							permiso,
							permitido,
						})),
					)
					.onConflictDoUpdate({
						target: [permisosRol.rol, permisosRol.permiso],
						set: {
							permitido: sql`excluded.permitido`,
							actualizadoEn: sql`now()`,
						},
					});
				// Con lo que ya estaba guardado. Lanzar deshace la transacción: no se
				// guarda nada.
				const queda = permisosDe(data.rol, await guardadosDelRol(tx, data.rol));
				if (!queda.pestanas.length) throw new Error(MIN_PESTANAS);
				if (!cubre(yo, queda))
					throw new Error("No puedes dar un permiso que tú no tienes.");
				return { ok: true };
			}),
		),
	);

// --- Permisos de un usuario -------------------------------------------------------
// Sigue a su rol (sin filas en permisos_usuario) o está personalizado: una copia
// completa que los cambios del rol no tocan. No para administradores, que pueden
// todo.
export const guardarPermisosUsuario = createServerFn({ method: "POST" })
	.validator(permisosUsuarioSchema)
	.handler(async ({ data }) =>
		conSesion([Permiso.ROLES_EDITAR], (db, yo) =>
			db.transaction(async (tx) => {
				if (data.id === yo.id)
					throw new Error("No puedes cambiar tus propios permisos.");
				const u = await usuarioGestionable(tx, yo, data.id);
				if (esAdmin(u.rol))
					throw new Error(
						"Un administrador tiene todos los permisos: no se personalizan.",
					);
				await tx
					.delete(permisosUsuario)
					.where(eq(permisosUsuario.usuarioId, data.id));
				const copia = data.permitidos ? copiaPermisos(data.permitidos) : [];
				const queda = permisosDe(
					u.rol,
					await guardadosDelRol(tx, u.rol),
					copia,
				);
				// Lanzar deshace la transacción: no se guarda nada.
				if (!queda.pestanas.length) throw new Error(MIN_PESTANAS);
				if (!cubre(yo, queda))
					throw new Error("No puedes dar un permiso que tú no tienes.");
				if (copia.length)
					await tx
						.insert(permisosUsuario)
						.values(copia.map((c) => ({ ...c, usuarioId: data.id })));
				return { ok: true };
			}),
		),
	);
