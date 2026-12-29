ALTER TABLE "permisos_rol" ALTER COLUMN "rol" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'lector';--> statement-breakpoint
ALTER TABLE "permisos_rol" ADD CONSTRAINT "permisos_rol_rol_roles_id_fk" FOREIGN KEY ("rol") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_rol_roles_id_fk" FOREIGN KEY ("rol") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
DROP TYPE "public"."rol_usuario";