// Todos los permisos de la web. Se validan siempre con esta constante, nunca con
// el texto: `conSesion([Permiso.ROLES_EDITAR], …)` en el servidor y
// `puede(Permiso.SOLICITUDES_EXCEL)` en las pantallas.
//
// Los nombres siguen a los de las pestañas; los valores son los que están
// guardados en permisos_rol y permisos_usuario, así que no se cambian. Para
// agregar uno: su línea aquí y su nombre en NOMBRE_PERMISO (src/lib/cuenta.ts);
// el orden de aquí es el de la pantalla Usuarios.
export const Permiso = {
	SOLICITUDES_VER: "detalle",
	SOLICITUDES_BUSCADOR: "detalle:buscador",
	SOLICITUDES_PERIODO: "detalle:periodo",
	SOLICITUDES_ESTADOS: "detalle:estados",
	SOLICITUDES_FILTROS: "detalle:filtros",
	SOLICITUDES_COLUMNAS: "detalle:columnas",
	SOLICITUDES_EXCEL: "detalle:excel",

	RESUMEN_VER: "resumen",
	RESUMEN_FILTROS: "resumen:filtros",
	RESUMEN_EXCEL: "resumen:excel",

	REPORTES_VER: "constructor",
	REPORTES_PRODUCCION: "constructor:produccion",
	REPORTES_INICIATIVAS: "constructor:iniciativas",
	REPORTES_PENDIENTES: "constructor:pendientes",
	REPORTES_PRIORIZADOS: "constructor:priorizados",
	REPORTES_CREAR: "constructor:crear",
	REPORTES_FILTROS: "constructor:filtros",
	REPORTES_COLUMNAS: "constructor:columnas",
	REPORTES_EXCEL: "constructor:excel",

	TAREAS_VER: "tareas",
	TAREAS_BUSCADOR: "tareas:buscador",
	TAREAS_FILTROS: "tareas:filtros",
	TAREAS_COLUMNAS: "tareas:columnas",
	TAREAS_EXCEL: "tareas:excel",

	GLOSARIO_VER: "glosario",
	GLOSARIO_BUSCADOR: "glosario:buscador",

	DATOS_FICHA: "datos:ficha",
	DATOS_TAREAS: "datos:tareas",
	FECHA_ULTIMO_INGRESO: "fecha:fecha_ultimo_ingreso",
	FECHA_TENTATIVA_PRODUCCION: "fecha:fecha_tentativa_producción",
	FECHA_REQUERIDA: "fecha:fecha_requerida",
	FECHA_TENTATIVA_TI: "fecha:fecha_tentativa_ti",
	FECHA_INICIO_DESARROLLO: "fecha:fecha_inicio_desarrollo",
	FECHA_FIN_DESARROLLO: "fecha:fecha_fin_desarrollo",
	FECHA_FIN_QA: "fecha:fecha_fin_qa",
	FECHA_FIN_UAT: "fecha:fecha_fin_uat",
	FECHA_PRODUCCION: "fecha:fecha_produccion",

	// De administración: sin guardar nada, no se tienen (los demás, sí).
	ARCHIVO_CARGAR: "admin:cargar",
	USUARIOS_EDITAR: "admin:usuarios",
	CONTRASENAS_RESETEAR: "admin:contrasenas",
	ROLES_EDITAR: "admin:roles",
} as const;
export type Permiso = (typeof Permiso)[keyof typeof Permiso];
