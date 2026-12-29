// Sesión en el servidor (no importar desde el navegador: usa la base y las
// cookies de la petición). La cookie httpOnly lleva un token aleatorio; la tabla
// `sesiones` guarda su SHA-256. Cerrar sesión, bloquear a alguien o resetear su
// contraseña borra sus sesiones y deja de valer en la siguiente petición.
//
// Todas las funciones de servidor que leen o escriben datos pasan por
// `conSesion(requisito, …)`: sin sesión responden con un redirect a /login; con
// un rol que no alcanza, con un error, y si piden una pestaña que el usuario no
// tiene permitida, con un redirect a la primera que sí. Úsalo solo dentro de
// los handlers, así el compilador lo saca del código del navegador.

import { redirect } from "@tanstack/react-router";
import { deleteCookie, getCookie } from "@tanstack/react-start/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { conDb, type Database } from "#/db";
import { sesiones, usuarios } from "#/db/schema";
import { hashToken } from "#/lib/contrasena";
import {
	esAdmin,
	type Funcion,
	inicioDe,
	type PermisosPropios,
	type Pestana,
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
	// Pestañas que un administrador le quitó a su rol, en la misma consulta.
	// Columna escrita a mano: drizzle la dejaría sin calificar en la subconsulta.
	ocultas: sql<
		string[]
	>`coalesce((select array_agg(p.permiso) from permisos_rol p where p.rol = "usuarios"."rol" and not p.permitido), '{}')`,
	// Su copia de permisos si está personalizado (entonces el rol no cuenta).
	propios: sql<PermisosPropios>`coalesce((select json_agg(json_build_object('permiso', p.permiso, 'permitido', p.permitido)) from permisos_usuario p where p.usuario_id = "usuarios"."id"), '[]'::json)`,
};

export async function leerSesion(db: Database): Promise<Usuario | null> {
	const token = getCookie(COOKIE);
	if (!token) return null;
	const [u] = await db
		.select(columnasUsuario)
		.from(sesiones)
		.innerJoin(usuarios, eq(usuarios.id, sesiones.usuarioId))
		.where(
			and(
				eq(sesiones.tokenHash, await hashToken(token)),
				gt(sesiones.expiraEn, sql`now()`),
				eq(usuarios.estado, "activo"),
			),
		)
		.limit(1);
	if (!u) return null;
	const { ocultas, propios, ...datos } = u;
	return { ...datos, ...permisosDe(u.rol, ocultas, propios) };
}

// "lector": cualquier sesión; "admin": administrador o cuenta maestra;
// { pestana }: que pueda abrir alguna de esas pestañas (los datos que comparten
// Detalle y Constructor, por ejemplo).
export type Requisito =
	| "lector"
	| "admin"
	| { pestana: Pestana | readonly Pestana[] };

// Dentro de un handler: corta si no tiene esa función de la pestaña.
export function exigir(usuario: Usuario, funcion: Funcion) {
	if (!usuario.funciones.includes(funcion)) throw new Error(SIN_FUNCION);
}

// Abre la base, exige una sesión válida que cumpla `requisito` y corre `fn`.
export function conSesion<T>(
	requisito: Requisito,
	fn: (db: Database, usuario: Usuario) => Promise<T>,
) {
	return conDb(async (db) => {
		const usuario = await leerSesion(db);
		if (!usuario) {
			deleteCookie(COOKIE, { path: "/" });
			throw redirect({ to: "/login" });
		}
		if (requisito === "admin" && !esAdmin(usuario.rol))
			throw new Error(SIN_PERMISO);
		if (typeof requisito === "object") {
			const piden: readonly Pestana[] =
				typeof requisito.pestana === "string"
					? [requisito.pestana]
					: requisito.pestana;
			if (!piden.some((p) => usuario.pestanas.includes(p)))
				throw redirect({ to: inicioDe(usuario.pestanas) });
		}
		return fn(db, usuario);
	});
}
