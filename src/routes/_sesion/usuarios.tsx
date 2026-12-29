// Usuarios, roles y permisos: los roles a la izquierda; a la derecha, las
// personas del rol abierto y sus permisos. Diseño de la imagen que dio el dueño
// (2026-12-29). El rol abierto va en la URL (`rol`).

import {
	createFileRoute,
	Link,
	redirect,
	useRouter,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
	MarcoCuenta,
	mensajeError,
	nombreDe,
	usePuede,
	useUsuario,
} from "#/components/reporteria/Cuenta";
import {
	Clave,
	Confirmar,
	FormRol,
	FormUsuario,
} from "#/components/reporteria/DialogosUsuarios";
import {
	cuantosPermisos,
	PermisosRol,
	PermisosUsuario,
} from "#/components/reporteria/Permisos";
import { Permiso } from "#/lib/constants";
import {
	cubre,
	esAdmin,
	esRolBase,
	IDS_PERMISO,
	permisosDe,
	SIN_PERMISO,
} from "#/lib/cuenta";
import { abrirVista } from "#/server/sesion";
import {
	actualizarUsuario,
	eliminarRol,
	type FilaRol,
	type FilaUsuario,
	obtenerGestion,
	resetearContrasena,
} from "#/server/usuarios";

export const Route = createFileRoute("/_sesion/usuarios")({
	validateSearch: z.object({
		rol: z.string().default("lector").catch("lector"),
	}),
	loader: async () => {
		try {
			return await obtenerGestion();
		} catch (e) {
			// Quien llega aquí por la URL sin gestionar usuarios vuelve al inicio.
			if (e instanceof Error && e.message === SIN_PERMISO)
				throw redirect({ to: "/" });
			throw e;
		}
	},
	head: () => ({
		meta: [
			{ title: "Usuarios, roles y permisos | Sistematización y Herramientas" },
		],
	}),
	component: Usuarios,
});

type Abierto =
	| { tipo: "crear" }
	| { tipo: "editar" | "permisos" | "resetear" | "bloquear"; u: FilaUsuario }
	| { tipo: "mover"; u: FilaUsuario; a: FilaRol }
	| { tipo: "clave"; nombre: string; contrasena: string; nuevo: boolean }
	| { tipo: "rol-nuevo" | "rol-nombre" | "rol-eliminar" };

const personas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`);
const cuenta = (u: FilaUsuario) => u.usuario ?? u.email ?? "";
// Sin tildes ni mayúsculas, para buscar.
const llano = (t: string) =>
	t
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();

// Con más personas que estas, la lista se pliega: los permisos van debajo.
const A_LA_VISTA = 6;

function Usuarios() {
	const { usuarios, roles } = Route.useLoaderData();
	const { rol: rolId } = Route.useSearch();
	const navegar = Route.useNavigate();
	const router = useRouter();
	const yo = useUsuario();
	const puede = usePuede();
	const actualizar = useServerFn(actualizarUsuario);
	const resetear = useServerFn(resetearContrasena);
	const eliminar = useServerFn(eliminarRol);
	const ver = useServerFn(abrirVista);
	const [error, setError] = useState("");
	const [abierto, setAbierto] = useState<Abierto | null>(null);
	const [q, setQ] = useState("");
	// La persona elegida en el buscador, resaltada en su rol.
	const [elegida, setElegida] = useState("");
	const [todas, setTodas] = useState(false);

	const rol =
		roles.find((r) => r.id === rolId) ?? roles.find((r) => r.id === "lector");
	if (!rol) return null;
	const cerrar = () => setAbierto(null);
	const abrirRol = (id: string) => {
		setTodas(false);
		return navegar({ search: { rol: id }, replace: true });
	};
	const previsualizar = async (u: FilaUsuario) => {
		setError("");
		try {
			const r = await ver({ data: { id: u.id } });
			// Sin respuesta: la sesión venció y ya va al login.
			if (r) window.location.assign("/");
		} catch (e) {
			setError(mensajeError(e));
		}
	};
	const releer = () => router.invalidate({ sync: true });

	// Lo que quien mira puede tocar: nada que pueda más que él. El servidor lo
	// vuelve a comprobar.
	const alcanza = (r: FilaRol) =>
		r.id !== "root" && cubre(yo, permisosDe(r.id, r.permisos));
	const gestiona = (u: FilaUsuario) => {
		if (u.id === yo.id) return true;
		if (u.rol === "root") return false;
		const suRol = roles.find((r) => r.id === u.rol);
		return cubre(yo, permisosDe(u.rol, suRol?.permisos, u.propios));
	};
	const asignables = roles.filter(alcanza);
	const editaRoles = puede(Permiso.ROLES_EDITAR);
	const editaUsuarios = puede(Permiso.USUARIOS_EDITAR);

	const delRol = usuarios.filter((u) => u.rol === rol.id);
	const propias = delRol.filter((u) => u.propios.length).length;
	const editable =
		editaRoles && !esAdmin(rol.id) && rol.id !== yo.rol && alcanza(rol);
	const agregables =
		editaUsuarios && alcanza(rol)
			? usuarios.filter(
					(u) => u.rol !== rol.id && u.id !== yo.id && gestiona(u),
				)
			: [];
	const visibles =
		todas || delRol.length <= A_LA_VISTA
			? delRol
			: delRol.filter((u, i) => i < A_LA_VISTA || u.id === elegida);

	const buscado = llano(q.trim());
	const hallados = buscado
		? usuarios.filter((u) =>
				llano(`${nombreDe(u)} ${u.usuario ?? ""} ${u.email ?? ""}`).includes(
					buscado,
				),
			)
		: [];

	const nota =
		rol.id === "root"
			? "Puede todo y solo se modifica entrando con ella."
			: rol.id === "admin"
				? "Tiene siempre todos los permisos."
				: rol.id === yo.rol
					? "Es tu rol: sus permisos los cambia otra persona."
					: !editaRoles
						? "Puedes ver sus permisos, pero no cambiarlos."
						: !alcanza(rol)
							? "Tiene permisos que tú no tienes, así que no puedes cambiarlo."
							: propias
								? `Lo que marques rige para todo el rol, menos para ${personas(propias)} con permisos personalizados.`
								: delRol.length
									? "Todas las personas del rol tienen exactamente estos permisos."
									: "Nadie tiene este rol todavía. Marca lo que podrá ver y usar.";

	return (
		<MarcoCuenta subtitulo="Gestión de usuarios.">
			<div className="ur-cab">
				<h2 className="rp-h2">Usuarios, roles y permisos</h2>
				<p className="rp-sub">
					Cada persona tiene un rol y sus permisos. Si alguien necesita algo
					distinto, personaliza solo los suyos.
				</p>
			</div>
			<div className="ur">
				<aside className="rp-card ur-lado" aria-label="Roles y búsqueda">
					<div className="cu-campo">
						<label htmlFor="ur-q">Buscar por usuario o correo</label>
						<input
							id="ur-q"
							type="search"
							value={q}
							onChange={(e) => setQ(e.target.value)}
							autoComplete="off"
							placeholder="ana.paredes o ana.paredes@…"
						/>
					</div>
					{buscado ? (
						<ul className="ur-roles" aria-label="Personas encontradas">
							{hallados.map((u) => (
								<li key={u.id}>
									<button
										type="button"
										className="ur-rol"
										onClick={() => {
											setQ("");
											setElegida(u.id);
											abrirRol(u.rol);
										}}
									>
										<b>{nombreDe(u)}</b>
										<small>{cuenta(u)}</small>
										<span>{roles.find((r) => r.id === u.rol)?.nombre}</span>
									</button>
								</li>
							))}
							{hallados.length ? null : (
								<li className="ur-nadie" aria-live="polite">
									Nadie coincide con “{q.trim()}”.
								</li>
							)}
						</ul>
					) : (
						<ul className="ur-roles" aria-label="Roles">
							{roles.map((r) => (
								<li key={r.id}>
									<Link
										from="/usuarios"
										to="/usuarios"
										search={{ rol: r.id }}
										replace
										resetScroll={false}
										className="ur-rol"
										aria-current={r.id === rol.id ? "true" : undefined}
										onClick={() => {
											setElegida("");
											setTodas(false);
										}}
									>
										<b>{r.nombre}</b>
										<small>
											{cuantosPermisos(r)} de {IDS_PERMISO.length} permisos
										</small>
										<span>
											{personas(usuarios.filter((u) => u.rol === r.id).length)}
										</span>
									</Link>
								</li>
							))}
						</ul>
					)}
					{editaRoles && asignables.length ? (
						<button
							type="button"
							className="rp-pill cu-prim"
							onClick={() => setAbierto({ tipo: "rol-nuevo" })}
						>
							+ Nuevo rol
						</button>
					) : null}
					{editaUsuarios && asignables.length ? (
						<button
							type="button"
							className="rp-pill ur-nuevo"
							onClick={() => setAbierto({ tipo: "crear" })}
						>
							+ Nuevo usuario
						</button>
					) : null}
				</aside>

				<section className="rp-card ur-rol-abierto" aria-labelledby="ur-t">
					<div className="ur-tit">
						<h3 id="ur-t">
							{rol.id === "root" ? rol.nombre : `Rol ${rol.nombre}`}
						</h3>
						{editable && !esRolBase(rol.id) ? (
							<span className="ur-acc">
								<button
									type="button"
									className="rp-link"
									onClick={() => setAbierto({ tipo: "rol-nombre" })}
								>
									Cambiar nombre
								</button>
								<button
									type="button"
									className="rp-link"
									onClick={() => setAbierto({ tipo: "rol-eliminar" })}
								>
									Eliminar rol
								</button>
							</span>
						) : null}
					</div>
					<p className="rp-sub">{nota}</p>

					<div className="ur-agregar">
						<b>{personas(delRol.length)}</b>
						{agregables.length ? (
							<select
								aria-label={`Agregar a alguien al rol ${rol.nombre}`}
								value=""
								onChange={(e) => {
									const u = agregables.find((x) => x.id === e.target.value);
									if (u) setAbierto({ tipo: "mover", u, a: rol });
								}}
							>
								<option value="">+ Agregar por usuario o correo</option>
								{agregables.map((u) => (
									<option key={u.id} value={u.id}>
										{`${cuenta(u)} (${nombreDe(u)}, ${roles.find((r) => r.id === u.rol)?.nombre})`}
									</option>
								))}
							</select>
						) : null}
					</div>
					{error ? (
						<p className="cu-aviso err ur-error" role="alert">
							{error}
						</p>
					) : null}
					<ul className="ur-personas" aria-label={`Personas: ${rol.nombre}`}>
						{visibles.map((u) => (
							<Persona
								key={u.id}
								u={u}
								esYo={u.id === yo.id}
								elegida={u.id === elegida}
							>
								{gestiona(u) ? (
									<>
										{!esAdmin(u.rol) && u.id !== yo.id ? (
											<Accion
												u={u}
												t="Vista previa"
												onClick={() => previsualizar(u)}
											/>
										) : null}
										{editaRoles && !esAdmin(u.rol) && u.id !== yo.id ? (
											<Accion
												u={u}
												t="Permisos"
												onClick={() => setAbierto({ tipo: "permisos", u })}
											/>
										) : null}
										{editaUsuarios ? (
											<Accion
												u={u}
												t="Editar datos"
												onClick={() => setAbierto({ tipo: "editar", u })}
											/>
										) : null}
										{puede(Permiso.CONTRASENAS_RESETEAR) && u.id !== yo.id ? (
											<Accion
												u={u}
												t="Resetear contraseña"
												onClick={() => setAbierto({ tipo: "resetear", u })}
											/>
										) : null}
										{editaUsuarios && u.id !== yo.id ? (
											<Accion
												u={u}
												t={u.estado === "activo" ? "Bloquear" : "Desbloquear"}
												onClick={() => setAbierto({ tipo: "bloquear", u })}
											/>
										) : null}
									</>
								) : null}
							</Persona>
						))}
					</ul>
					{delRol.length > A_LA_VISTA ? (
						<button
							type="button"
							className="rp-link ur-mas"
							aria-expanded={todas}
							onClick={() => setTodas((t) => !t)}
						>
							{todas ? "Ver menos personas" : `Ver las ${delRol.length}`}
						</button>
					) : null}

					<PermisosRol key={rol.id} rol={rol} editable={editable} />
				</section>
			</div>

			{abierto?.tipo === "crear" || abierto?.tipo === "editar" ? (
				<FormUsuario
					u={abierto.tipo === "editar" ? abierto.u : null}
					esYo={abierto.tipo === "editar" && abierto.u.id === yo.id}
					roles={asignables}
					rolInicial={
						(asignables.find((r) => r.id === rol.id) ?? asignables[0])?.id ?? ""
					}
					onCerrar={cerrar}
					onCreado={(nombre, contrasena) =>
						setAbierto({ tipo: "clave", nombre, contrasena, nuevo: true })
					}
				/>
			) : abierto?.tipo === "permisos" ? (
				<PermisosUsuario u={abierto.u} rol={rol} onCerrar={cerrar} />
			) : abierto?.tipo === "clave" ? (
				<Clave {...abierto} onCerrar={cerrar} />
			) : abierto?.tipo === "resetear" ? (
				<Confirmar
					titulo="Resetear contraseña"
					boton="Generar contraseña nueva"
					ocupado="Generando…"
					onCerrar={cerrar}
					hacer={async () => {
						const r = await resetear({ data: { id: abierto.u.id } });
						// Sin respuesta: la sesión venció y ya va al login.
						if (!r) return;
						await releer();
						setAbierto({
							tipo: "clave",
							nombre: nombreDe(abierto.u),
							contrasena: r.contrasena,
							nuevo: false,
						});
					}}
				>
					Se genera una contraseña nueva para <b>{nombreDe(abierto.u)}</b> y se
					cierran sus sesiones abiertas. La actual deja de servir.
				</Confirmar>
			) : abierto?.tipo === "bloquear" ? (
				<Confirmar
					titulo={
						abierto.u.estado === "activo"
							? "Bloquear usuario"
							: "Desbloquear usuario"
					}
					boton={abierto.u.estado === "activo" ? "Bloquear" : "Desbloquear"}
					ocupado="Guardando…"
					onCerrar={cerrar}
					hacer={async () => {
						await actualizar({
							data: {
								id: abierto.u.id,
								estado: abierto.u.estado === "activo" ? "bloqueado" : "activo",
							},
						});
						await releer();
						cerrar();
					}}
				>
					{abierto.u.estado === "activo" ? (
						<>
							<b>{nombreDe(abierto.u)}</b> no podrá entrar y se cierran sus
							sesiones abiertas. Puedes desbloquear su cuenta cuando quieras.
						</>
					) : (
						<>
							<b>{nombreDe(abierto.u)}</b> podrá volver a entrar con su misma
							contraseña.
						</>
					)}
				</Confirmar>
			) : abierto?.tipo === "mover" ? (
				<Confirmar
					titulo={`Agregar a ${abierto.a.nombre}`}
					boton="Cambiar de rol"
					ocupado="Guardando…"
					onCerrar={cerrar}
					hacer={async () => {
						await actualizar({
							data: { id: abierto.u.id, rol: abierto.a.id },
						});
						setElegida(abierto.u.id);
						await releer();
						cerrar();
					}}
				>
					<b>{nombreDe(abierto.u)}</b> deja el rol{" "}
					{roles.find((r) => r.id === abierto.u.rol)?.nombre} y pasa a{" "}
					{abierto.a.nombre}, con los permisos de ese rol.
					{abierto.u.propios.length
						? " Sus permisos personalizados se quitan."
						: null}
				</Confirmar>
			) : abierto?.tipo === "rol-nuevo" || abierto?.tipo === "rol-nombre" ? (
				<FormRol
					rol={abierto.tipo === "rol-nombre" ? rol : null}
					roles={asignables}
					desde={
						(asignables.find((r) => r.id === "lector") ?? asignables[0])?.id ??
						""
					}
					onCerrar={cerrar}
					onCreado={async (id) => {
						await releer();
						cerrar();
						await abrirRol(id);
					}}
				/>
			) : abierto?.tipo === "rol-eliminar" ? (
				delRol.length ? (
					<Confirmar titulo={`Eliminar ${rol.nombre}`} onCerrar={cerrar}>
						Este rol tiene {personas(delRol.length)}. Muévelas primero a otro
						rol desde Editar datos y después podrás eliminarlo.
					</Confirmar>
				) : (
					<Confirmar
						titulo={`Eliminar ${rol.nombre}`}
						boton="Eliminar rol"
						ocupado="Eliminando…"
						onCerrar={cerrar}
						hacer={async () => {
							await eliminar({ data: { id: rol.id } });
							await abrirRol("lector");
							await releer();
							cerrar();
						}}
					>
						Se borra el rol y lo que marcaste en él. No se puede deshacer.
					</Confirmar>
				)
			) : null}
		</MarcoCuenta>
	);
}

function Persona({
	u,
	esYo,
	elegida,
	children,
}: {
	u: FilaUsuario;
	esYo: boolean;
	elegida: boolean;
	children: React.ReactNode;
}) {
	const ref = useRef<HTMLLIElement>(null);
	useEffect(() => {
		if (elegida) ref.current?.scrollIntoView({ block: "nearest" });
	}, [elegida]);
	return (
		<li ref={ref} className={`ur-persona${elegida ? " on" : ""}`}>
			<span className="ur-quien">
				<b>
					{nombreDe(u)}
					{esYo ? " (tú)" : null}
				</b>
				<span>{cuenta(u)}</span>
				{u.usuario && u.email ? <span>{u.email}</span> : null}
				<span className={`cu-estado ${u.estado}`}>
					{u.estado === "activo" ? "Activo" : "Bloqueado"}
				</span>
				{u.propios.length ? (
					<span className="ur-propios">Permisos personalizados</span>
				) : null}
			</span>
			<span className="ur-acc">{children}</span>
		</li>
	);
}

function Accion({
	u,
	t,
	onClick,
}: {
	u: FilaUsuario;
	t: string;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			className="rp-link"
			aria-label={`${t}: ${nombreDe(u)}`}
			onClick={onClick}
		>
			{t}
		</button>
	);
}
