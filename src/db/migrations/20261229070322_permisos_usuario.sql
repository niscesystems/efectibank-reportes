CREATE TABLE "permisos_usuario" (
	"usuario_id" uuid NOT NULL,
	"permiso" text NOT NULL,
	"permitido" boolean NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permisos_usuario_usuario_id_permiso_pk" PRIMARY KEY("usuario_id","permiso")
);
--> statement-breakpoint
ALTER TABLE "permisos_usuario" ADD CONSTRAINT "permisos_usuario_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;