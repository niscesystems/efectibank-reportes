// Sesión en el servidor (no importar desde el navegador: usa la base y las
// cookies de la petición). La cookie httpOnly lleva un token aleatorio; la tabla
// `sesiones` guarda su SHA-256. Cerrar sesión, bloquear a alguien o resetear su
// contraseña borra sus sesiones y deja de valer en la siguiente petición.
//
// Todas las funciones de servidor que leen o escriben datos pasan por
// `conSesion([Permiso.X], …)`: sin sesión responden con un redirect a /login; con
// permisos que no alcanzan, con un error, y si piden una pestaña que el usuario no
// tiene permitida, con un redirect a la primera que sí. Úsalo solo dentro de
// los handlers (las que escriben, siempre con method: "POST": así la vista previa
// las rechaza), y el compilador lo saca del código del navegador.

import { redirect } from "@tanstack/react-router";
import {
	deleteCookie,
	getCookie,
	getRequest,
} from "@tanstack/react-start/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { conDb, type Database } from "#/db";
import { roles, sesiones, usuarios } from "#/db/schema";
import type { Permiso } from "#/lib/constants";
import { hashToken } from "#/lib/contrasena";
import {
	cubre,
	EN_VISTA,
	esAdmin,
	GESTION,
	IDS_PESTANA,
	inicioDe,
	type Permisos,
	type PermisosGuardados,
	permisosDe,
	SIN_FUNCION,
	SIN_PERMISO,
	type Usuario,
} from "#/lib/cuenta";

export const COOKIE = "bp_sesion";
// Una sesión dura 12 horas; después hay que volver a entrar.
export const DURACION_S = 12 * 60 * 60;

const columnasUsuario = {
	id: usuarios.id,
	nombre: usuarios.nombre,
	apellido: usuarios.apellido,
	usuario: usuarios.usuario,
	email: usuarios.email,
	rol: usuarios.rol,
	rolNombre: roles.nombre,
	// Lo guardado para su rol, en la misma consulta. Columna escrita a mano:
	// drizzle la dejaría sin calificar en la subconsulta.
	delRol: sql<PermisosGuardados>`coalesce((select json_agg(json_build_object('permiso', p.permiso, 'permitido', p.permitido)) from permisos_rol p where p.rol = "usuarios"."rol"), '[]'::json)`,
	// Su copia de permisos si está personalizado (entonces el rol no cuenta).
	propios: sql<PermisosGuardados>`coalesce((select json_agg(json_build_object('permiso', p.permiso, 'permitido', p.permitido)) from permisos_usuario p where p.usuario_id = "usuarios"."id"), '[]'::json)`,
};

type FilaSesion = Omit<Usuario, keyof Permisos | "vista"> & {
	delRol: PermisosGuardados;
	propios: PermisosGuardados;
};
const conPermisos = ({ delRol, propios, ...u }: FilaSesion): Usuario => ({
	...u,
	...permisosDe(u.rol, delRol, propios),
});

export async function leerSesion(db: Database): Promise<Usuario | null> {
	const token = getCookie(COOKIE);
	if (!token) return null;
	const [u] = await db
		.select(columnasUsuario)
		.from(sesiones)
		.innerJoin(usuarios, eq(usuarios.id, sesiones.usuarioId))
		.innerJoin(roles, eq(roles.id, usuarios.rol))
		.where(
			and(
				eq(sesiones.tokenHash, await hashToken(token)),
				gt(sesiones.expiraEn, sql`now()`),
				eq(usuarios.estado, "activo"),
			),
		)
		.limit(1);
	if (!u) return null;
	const yo = conPermisos(u);
	const id = getCookie(COOKIE_VISTA);
	if (!id) return yo;
	const otro = await personaDeVista(db, yo, id);
	if (otro) return { ...otro, vista: true };
	// Ya no puede verla (le quitaron el permiso, o esa persona ahora puede más).
	deleteCookie(COOKIE_VISTA, { path: "/" });
	return yo;
}

// Vista previa: quien gestiona usuarios ve la web como la vería otra persona. La
// cookie solo dice a quién; en cada petición se comprueba, con la sesión real,
// que quien mira gestione usuarios y tenga todo lo que esa persona tiene. Dura
// una hora o hasta salir.
export const COOKIE_VISTA = "bp_vista";
export const DURACION_VISTA_S = 60 * 60;

export async function personaDeVista(db: Database, yo: Usuario, id: string) {
	if (id === yo.id || !z.uuid().safeParse(id).success) return null;
	if (!GESTION.some((p) => yo.permisos.includes(p))) return null;
	const [u] = await db
		.select(columnasUsuario)
		.from(usuarios)
		.innerJoin(roles, eq(roles.id, usuarios.rol))
		.where(eq(usuarios.id, id))
		.limit(1);
	// Un administrador ve todo: no hay nada que previsualizar.
	if (!u || esAdmin(u.rol)) return null;
	const otro = conPermisos(u);
	return cubre(yo, otro) ? otro : null;
}

// Dentro de un handler: corta si no tiene ese permiso.
export function exigir(usuario: Usuario, permiso: Permiso) {
	if (!usuario.permisos.includes(permiso)) throw new Error(SIN_FUNCION);
}

// Abre la base, exige una sesión válida con alguno de los `permisos` y corre `fn`.
// Alcanza con uno; vacío, cualquier sesión. A quien le falta el de ver una pestaña
// lo lleva a la primera que sí ve; los demás responden con un error.
export function conSesion<T>(
	permisos: readonly Permiso[],
	fn: (db: Database, usuario: Usuario) => Promise<T>,
) {
	return conDb(async (db) => {
		const usuario = await leerSesion(db);
		if (!usuario) {
			deleteCookie(COOKIE, { path: "/" });
			throw redirect({ to: "/login" });
		}
		// Todo lo que escribe va por POST (el framework rechaza otro método).
		if (usuario.vista && getRequest().method !== "GET")
			throw new Error(EN_VISTA);
		if (
			permisos.length &&
			!permisos.some((p) => usuario.permisos.includes(p))
		) {
			if (IDS_PESTANA.some((p) => permisos.includes(p)))
				throw redirect({ to: inicioDe(usuario.pestanas) });
			throw new Error(SIN_PERMISO);
		}
		return fn(db, usuario);
	});
}
