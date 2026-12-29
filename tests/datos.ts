// Los datos de las pruebas: todo inventado, nada sale del Excel del banco. Se
// siembran de nuevo antes de cada prueba, así ninguna depende de la anterior.

import type { Client } from "pg";
import { hashContrasena } from "#/lib/contrasena";
import { IDS_PERMISO } from "#/lib/cuenta";

// Solo existe en la base temporal.
export const CLAVE = "PruebaLocal2026";

export const PERSONAS = {
	"jefa.prueba": { nombre: "Jefa", apellido: "Prueba", rol: "admin" },
	admin: { nombre: "Cuenta", apellido: "Maestra", rol: "root" },
	"ana.lectora": { nombre: "Ana", apellido: "Lectora", rol: "lector" },
	"beto.lector": { nombre: "Beto", apellido: "Lector", rol: "lector" },
} as const;
export type Persona = keyof typeof PERSONAS;

// Dos solicitudes: 90001 en Producción (17/12/2026) y 90002 en Desarrollo, con
// una tarea pendiente.
const SOLICITUDES = `
insert into registros(id_solicitud_equipo,solicitud,equipo,proyecto,nombre_solicitud,resumen_solicitud,area,negocio,usuario,estado,fecha_ultimo_ingreso,fecha_requerida,fecha_tentativa_ti,fecha_tentativa_produccion,fecha_inicio_desarrollo,fecha_fin_desarrollo,fecha_fin_qa,fecha_fin_uat,fecha_produccion) values
('SOLEQ_900001','90001','Equipo A','Proyecto X','Solicitud inventada uno','Resumen','Area','Negocio','persona.uno','Producción','2026-10-01','2026-11-02','2026-11-03','2026-12-04','2026-11-05','2026-11-06','2026-11-07','2026-11-08','2026-12-17'),
('SOLEQ_900002','90002','Equipo B','Proyecto X','Solicitud inventada dos','Resumen','Area','Negocio','persona.dos','Desarrollo','2026-10-11','2026-11-12','2026-11-13','2026-12-14','2026-11-15',null,null,null,null);
insert into tareas(id_tarea,tarea,id_solicitud_equipo,solicitud,nombre_solicitud,equipo,estado_tarea,responsable) values
('TAR_900001','Tarea inventada','SOLEQ_900002','90002','Solicitud inventada dos','Equipo B','Pendiente','persona.dos');
insert into glosario(estado,descripcion,orden) values('Desarrollo','En construcción',1),('Producción','Instalado',2);
insert into cargas(archivo,registros,tareas) values('inventado.xlsx',2,1);
`;

let hash: Promise<string> | undefined;

export async function sembrar(c: Client) {
	hash ??= hashContrasena(CLAVE);
	const h = await hash;
	await c.query(
		"truncate registros, tareas, listas, glosario, cargas, usuarios, sesiones, permisos_rol, permisos_usuario cascade",
	);
	await c.query("delete from roles where id not in ('root','admin','lector')");
	await c.query(SOLICITUDES);
	for (const [usuario, p] of Object.entries(PERSONAS))
		await c.query(
			"insert into usuarios(usuario,nombre,apellido,rol,contrasena_hash) values($1,$2,$3,$4,$5)",
			[usuario, p.nombre, p.apellido, p.rol, h],
		);
}

// Permisos personalizados, como los guarda la pantalla: la copia completa del
// Lector menos los que se quitan y más los que se dan.
export async function personalizar(
	c: Client,
	usuario: Persona,
	{ quita = [], da = [] }: { quita?: string[]; da?: string[] },
) {
	for (const p of IDS_PERMISO)
		await c.query(
			"insert into permisos_usuario(usuario_id,permiso,permitido) select id,$2,$3 from usuarios where usuario=$1",
			[
				usuario,
				p,
				da.includes(p) || (!p.startsWith("admin:") && !quita.includes(p)),
			],
		);
}

// Un rol nuevo, igual al Lector salvo lo que se indica, con esas personas.
export async function crearRol(
	c: Client,
	id: string,
	nombre: string,
	permisos: Record<string, boolean>,
	personas: Persona[] = [],
) {
	await c.query("insert into roles(id,nombre) values($1,$2)", [id, nombre]);
	for (const [p, si] of Object.entries(permisos))
		await c.query(
			"insert into permisos_rol(rol,permiso,permitido) values($1,$2,$3)",
			[id, p, si],
		);
	await c.query("update usuarios set rol=$1 where usuario = any($2)", [
		id,
		personas,
	]);
}
