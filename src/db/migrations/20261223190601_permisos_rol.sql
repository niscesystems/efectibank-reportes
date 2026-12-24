CREATE TABLE "permisos_rol" (
	"rol" "rol_usuario" NOT NULL,
	"permiso" text NOT NULL,
	"permitido" boolean NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permisos_rol_rol_permiso_pk" PRIMARY KEY("rol","permiso")
);
