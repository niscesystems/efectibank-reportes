import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	index,
	integer,
	pgEnum,
	pgTable,
	primaryKey,
	serial,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import { ESTADOS_USUARIO } from "#/lib/cuenta";

// --- Balas de plata -----------------------------------------------------------
// Copia columna por columna del Excel "balas de plata": hoja Reqs_instalados_V1
// (registros), hoja Tareas (tareas) y hoja Listas (listas).
// Los textos se guardan tal como están en la hoja (también "-", que en el Excel
// es distinto de una celda vacía); fechas y flags Si/No con su tipo ("-" = null).

const creadoEn = () =>
	timestamp("creado_en", { withTimezone: true }).defaultNow().notNull();
const actualizadoEn = () =>
	timestamp("actualizado_en", { withTimezone: true }).defaultNow().notNull();

// Una fila por solicitud y equipo (la web la llama "registro").
export const registros = pgTable(
	"registros",
	{
		// SOLEQ_001612: clave de la fila en el Excel.
		idSolicitudEquipo: text("id_solicitud_equipo").primaryKey(),
		// Número de solicitud del monolito; es texto porque hay filas con "ODM".
		solicitud: text().notNull(),
		fechaUltimoIngreso: date("fecha_ultimo_ingreso"),
		equipo: text(),
		proyecto: text(),
		nombreSolicitud: text("nombre_solicitud"),
		resumenSolicitud: text("resumen_solicitud"),
		area: text(),
		negocio: text(),
		usuario: text(),
		estado: text(),
		fechaRequerida: date("fecha_requerida"),
		fechaTentativaTi: date("fecha_tentativa_ti"),
		fechaTentativaProduccion: date("fecha_tentativa_produccion"),
		fechaInicioDesarrollo: date("fecha_inicio_desarrollo"),
		fechaFinDesarrollo: date("fecha_fin_desarrollo"),
		fechaFinQa: date("fecha_fin_qa"),
		fechaFinUat: date("fecha_fin_uat"),
		fechaProduccion: date("fecha_produccion"),
		flagRequiereComunicacion: boolean("flag_requiere_comunicacion"),
		responsableComunicacion: text("responsable_comunicacion"),
		flagComite: boolean("flag_comite"),
		comentario: text(),
		flagEliminado: boolean("flag_eliminado"),
		creadoEn: creadoEn(),
		actualizadoEn: actualizadoEn(),
	},
	(t) => [
		index("registros_solicitud").on(t.solicitud),
		index("registros_fecha_ultimo_ingreso").on(t.fechaUltimoIngreso),
		index("registros_fecha_produccion").on(t.fechaProduccion),
	],
);

// Una fila por tarea. Sin id_solicitud_equipo es una iniciativa que aún no
// tiene registro; solicitud, nombre y equipo se escriben en la tarea igual que
// en el Excel.
export const tareas = pgTable(
	"tareas",
	{
		// TAR_000044
		idTarea: text("id_tarea").primaryKey(),
		tarea: text(),
		idSolicitudEquipo: text("id_solicitud_equipo").references(
			() => registros.idSolicitudEquipo,
			{ onDelete: "set null" },
		),
		solicitud: text(),
		nombreSolicitud: text("nombre_solicitud"),
		equipo: text(),
		estadoTarea: text("estado_tarea"),
		fechaFinTarea: date("fecha_fin_tarea"),
		responsable: text(),
		comentarios: text(),
		flagEliminado: boolean("flag_eliminado"),
		creadoEn: creadoEn(),
		actualizadoEn: actualizadoEn(),
	},
	(t) => [index("tareas_id_solicitud_equipo").on(t.idSolicitudEquipo)],
);

// Hoja Listas: los valores de cada desplegable, en el orden del Excel. Un valor
// se desactiva en vez de borrarse para no perder el histórico.
export const LISTAS = [
	"equipos",
	"proyectos",
	"areas",
	"negocios",
	"usuarios",
	"estados",
	"estados_tarea",
] as const;
export type Lista = (typeof LISTAS)[number];

export const listas = pgTable(
	"listas",
	{
		id: serial().primaryKey(),
		lista: text().$type<Lista>().notNull(),
		valor: text().notNull(),
		orden: integer().notNull(),
		activo: boolean().notNull().default(true),
		creadoEn: creadoEn(),
	},
	(t) => [uniqueIndex("listas_lista_valor").on(t.lista, t.valor)],
);

// Cada vez que se carga el Excel con "Cargar Archivo": la última fila es la que
// muestra el encabezado ("bp.xlsx, cargado el 22 dic. 2026 a las 02:49 a. m.").
// Hoja Glosario: cada estado con su descripción, en el orden de la hoja (que es
// el recorrido de una solicitud). La clave es el nombre del estado tal cual.
export const glosario = pgTable("glosario", {
	estado: text().primaryKey(),
	descripcion: text(),
	orden: integer().notNull(),
	creadoEn: creadoEn(),
	actualizadoEn: actualizadoEn(),
});

export const cargas = pgTable("cargas", {
	id: serial().primaryKey(),
	archivo: text().notNull(),
	registros: integer().notNull(),
	tareas: integer().notNull(),
	cargadoEn: timestamp("cargado_en", { withTimezone: true })
		.defaultNow()
		.notNull(),
});

// --- Usuarios y sesiones ------------------------------------------------------
// Acceso con usuario o correo y contraseña. Lo que ve y puede cada uno sale de su
// rol. Un usuario bloqueado no puede entrar y pierde sus sesiones.

// Los tres base (root, admin y lector, sembrados por la migración roles_base) y
// los que se crean en la pantalla Usuarios, con un uuid por id.
export const roles = pgTable("roles", {
	id: text().primaryKey(),
	nombre: text().notNull().unique(),
	creadoEn: creadoEn(),
	actualizadoEn: actualizadoEn(),
});

export const estadoUsuario = pgEnum("estado_usuario", ESTADOS_USUARIO);

export const usuarios = pgTable(
	"usuarios",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		nombre: text("nombre").notNull(),
		apellido: text("apellido").notNull(),
		// Nombre de usuario para entrar (nestor.castillo), en minúsculas. La web
		// lo exige; puede faltar en usuarios creados antes, que entran con el correo.
		usuario: text("usuario").unique(),
		// Opcional, en minúsculas; también sirve para entrar.
		email: text("email").unique(),
		// "pbkdf2-sha256$<iteraciones>$<sal>$<hash>" (ver src/lib/contrasena.ts).
		contrasenaHash: text("contrasena_hash").notNull(),
		rol: text("rol")
			.notNull()
			.default("lector")
			.references(() => roles.id),
		estado: estadoUsuario("estado").notNull().default("activo"),
		creadoEn: creadoEn(),
		actualizadoEn: actualizadoEn(),
	},
	// Una sola cuenta maestra (root): lo cuidan db:root y la pantalla Usuarios, que
	// no deja asignar ese rol.
	(t) => [
		// Todos tienen con qué entrar: usuario, correo o los dos.
		check(
			"usuarios_usuario_o_email",
			sql`${t.usuario} is not null or ${t.email} is not null`,
		),
	],
);

// Permisos por rol que se marcan en la pantalla Usuarios: una fila
// por permiso del catálogo (GRUPOS_PERMISO en src/lib/cuenta.ts), por su id:
// "tareas", "detalle:excel", "datos:ficha", "fecha:fecha_produccion". El
// administrador y la cuenta maestra ven todo sin filas aquí. Sin fila, el permiso
// está concedido, salvo los de administración (admin:*).
export const permisosRol = pgTable(
	"permisos_rol",
	{
		rol: text("rol")
			.notNull()
			.references(() => roles.id, { onDelete: "cascade" }),
		permiso: text().notNull(),
		permitido: boolean().notNull(),
		actualizadoEn: actualizadoEn(),
	},
	(t) => [primaryKey({ columns: [t.rol, t.permiso] })],
);

// Permisos personalizados de un usuario: una copia completa del catálogo, que los
// cambios de su rol (permisos_rol) no tocan. Sin filas, el usuario sigue a su
// rol. No se usan con administradores.
export const permisosUsuario = pgTable(
	"permisos_usuario",
	{
		usuarioId: uuid("usuario_id")
			.notNull()
			.references(() => usuarios.id, { onDelete: "cascade" }),
		permiso: text().notNull(),
		permitido: boolean().notNull(),
		actualizadoEn: actualizadoEn(),
	},
	(t) => [primaryKey({ columns: [t.usuarioId, t.permiso] })],
);

// Una fila por sesión abierta. La cookie lleva un token aleatorio; aquí se
// guarda solo su SHA-256, así que la base no sirve para entrar.
export const sesiones = pgTable(
	"sesiones",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		usuarioId: uuid("usuario_id")
			.notNull()
			.references(() => usuarios.id, { onDelete: "cascade" }),
		tokenHash: text("token_hash").notNull().unique(),
		expiraEn: timestamp("expira_en", { withTimezone: true }).notNull(),
		creadoEn: creadoEn(),
	},
	(t) => [index("sesiones_usuario_idx").on(t.usuarioId)],
);
