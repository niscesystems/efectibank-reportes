-- Los roles base. Van antes de roles_en_tabla, que enlaza usuarios y permisos_rol
-- con esta tabla. Son datos: el esquema sale de las migraciones generadas.
INSERT INTO "roles" ("id", "nombre") VALUES
	('root', 'Cuenta maestra'),
	('admin', 'Administrador'),
	('lector', 'Lector')
ON CONFLICT ("id") DO NOTHING;
