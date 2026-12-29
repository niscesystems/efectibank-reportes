import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import {
	Campo,
	erroresPorCampo,
	MarcoCuenta,
	mensajeError,
} from "#/components/reporteria/Cuenta";
import { type Col, isoDMY, lbl } from "#/lib/balas";
import {
	type CambioPermiso,
	FECHAS_PERMISO,
	MIN_PESTANAS,
	mapaPropios,
	NOMBRE_ROL,
	PESTANAS,
	type Permisos as PermisosRol,
	permisoFecha,
	ROLES_ASIGNABLES,
	SIN_PERMISO,
	sugerirUsuario,
	usuarioSchema,
} from "#/lib/cuenta";
import {
	actualizarUsuario,
	crearUsuario,
	type FilaUsuario,
	guardarPermisos,
	guardarPermisosUsuario,
	listarUsuarios,
	obtenerPermisos,
	resetearContrasena,
} from "#/server/usuarios";

export const Route = createFileRoute("/_sesion/usuarios")({
	loader: async () => {
		try {
			const [lista, permisos] = await Promise.all([
				listarUsuarios(),
				obtenerPermisos(),
			]);
			return { ...lista, permisos };
		} catch (e) {
			// Un lector que llega aquí por la URL vuelve al Detalle.
			if (e instanceof Error && e.message === SIN_PERMISO)
				throw redirect({ to: "/" });
			throw e;
		}
	},
	head: () => ({
		meta: [{ title: "Usuarios | Sistematización y Herramientas" }],
	}),
	component: Usuarios,
});

type Abierto =
	| { tipo: "crear" }
	| { tipo: "editar"; u: FilaUsuario }
	| { tipo: "resetear"; u: FilaUsuario }
	| { tipo: "permisos"; u: FilaUsuario }
	| { tipo: "clave"; nombre: string; contrasena: string; nuevo: boolean };

const nombreDe = (u: Pick<FilaUsuario, "nombre" | "apellido">) =>
	`${u.nombre} ${u.apellido}`;

function Usuarios() {
	const { yo, usuarios, permisos } = Route.useLoaderData();
	const [abierto, setAbierto] = useState<Abierto | null>(null);
	// Los del rol, compartidos: los propios de un usuario se comparan con ellos.
	const [lector, setLector] = useState(permisos.lector);
	const activos = usuarios.filter((u) => u.estado === "activo").length;

	return (
		<MarcoCuenta subtitulo="Gestión de usuarios.">
			<section className="cu-usuarios" aria-labelledby="usuarios-t">
				<div className="cu-cab">
					<div>
						<h2 className="rp-h2" id="usuarios-t">
							Usuarios
						</h2>
						<p className="rp-sub">
							Quién puede entrar al dashboard, con su usuario o su correo.{" "}
							<b>Administrador</b>: ve todo, carga el Excel y gestiona usuarios.{" "}
							<b>Lector</b>: ve las pestañas y fechas que marques en Permisos
							por rol, la ficha y descarga Excel; con <b>Permisos</b> le das o
							le quitas algo solo a esa persona, sin cambiar el rol. La{" "}
							<b>cuenta maestra</b> (usuario admin) puede todo y solo se
							modifica entrando con ella.
						</p>
					</div>
					<button
						type="button"
						className="rp-pill cu-prim"
						onClick={() => setAbierto({ tipo: "crear" })}
					>
						+ Nuevo usuario
					</button>
				</div>
				<div className="rp-tablewrap">
					<table className="rp-table">
						<caption className="sr-only">
							{usuarios.length} usuarios, {activos} activos
						</caption>
						<thead>
							<tr>
								<th scope="col">Nombre</th>
								<th scope="col">Usuario</th>
								<th scope="col">Correo</th>
								<th scope="col">Rol</th>
								<th scope="col">Estado</th>
								<th scope="col">Sesiones abiertas</th>
								<th scope="col">Creado</th>
								<th scope="col">
									<span className="sr-only">Acciones</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{usuarios.map((u) => (
								<tr key={u.id}>
									<td>
										{nombreDe(u)}
										{u.id === yo ? <span className="cu-tu"> (tú)</span> : null}
									</td>
									<td>
										{u.usuario ?? <span className="cu-tu">Sin usuario</span>}
									</td>
									<td>{u.email ?? <span className="cu-tu">—</span>}</td>
									<td>
										{NOMBRE_ROL[u.rol]}
										<Propios u={u} />
									</td>
									<td>
										<span className={`cu-estado ${u.estado}`}>
											{u.estado === "activo" ? "Activo" : "Bloqueado"}
										</span>
									</td>
									<td>{u.sesiones}</td>
									<td>{isoDMY(u.creadoEn.slice(0, 10))}</td>
									<td className="cu-acc">
										{/* A la cuenta maestra solo la edita ella misma. */}
										{u.rol === "root" && u.id !== yo ? null : (
											<span className="cu-acc-btns">
												<button
													type="button"
													className="rp-link"
													onClick={() => setAbierto({ tipo: "editar", u })}
												>
													Editar
												</button>
												{u.rol === "lector" ? (
													<button
														type="button"
														className="rp-link"
														onClick={() => setAbierto({ tipo: "permisos", u })}
													>
														Permisos
													</button>
												) : null}
												{u.id !== yo ? (
													<button
														type="button"
														className="rp-link"
														onClick={() => setAbierto({ tipo: "resetear", u })}
													>
														Resetear contraseña
													</button>
												) : null}
											</span>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
			<Permisos lector={lector} setLector={setLector} />
			{abierto?.tipo === "crear" || abierto?.tipo === "editar" ? (
				<FormUsuario
					u={abierto.tipo === "editar" ? abierto.u : null}
					esYo={abierto.tipo === "editar" && abierto.u.id === yo}
					onCerrar={() => setAbierto(null)}
					onCreado={(nombre, contrasena) =>
						setAbierto({ tipo: "clave", nombre, contrasena, nuevo: true })
					}
				/>
			) : abierto?.tipo === "resetear" ? (
				<Resetear
					u={abierto.u}
					onCerrar={() => setAbierto(null)}
					onHecho={(contrasena) =>
						setAbierto({
							tipo: "clave",
							nombre: nombreDe(abierto.u),
							contrasena,
							nuevo: false,
						})
					}
				/>
			) : abierto?.tipo === "permisos" ? (
				<PermisosUsuario
					u={abierto.u}
					rol={lector}
					onCerrar={() => setAbierto(null)}
				/>
			) : abierto?.tipo === "clave" ? (
				<Clave {...abierto} onCerrar={() => setAbierto(null)} />
			) : null}
		</MarcoCuenta>
	);
}

// <dialog> modal: Escape o "Cancelar" lo cierran.
function Dialogo({
	titulo,
	clase = "",
	onCerrar,
	children,
}: {
	titulo: string;
	clase?: string;
	onCerrar: () => void;
	children: React.ReactNode;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		ref.current?.showModal();
	}, []);
	return (
		<dialog
			ref={ref}
			className={`cu-dlg ${clase}`}
			aria-labelledby="dlg-t"
			onCancel={(e) => {
				e.preventDefault();
				onCerrar();
			}}
		>
			<h2 className="rp-h2" id="dlg-t">
				{titulo}
			</h2>
			{children}
		</dialog>
	);
}

function FormUsuario({
	u,
	esYo,
	onCerrar,
	onCreado,
}: {
	u: FilaUsuario | null;
	esYo: boolean;
	onCerrar: () => void;
	onCreado: (nombre: string, contrasena: string) => void;
}) {
	const router = useRouter();
	const crear = useServerFn(crearUsuario);
	const actualizar = useServerFn(actualizarUsuario);
	const [errores, setErrores] = useState<Record<string, string>>({});
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const maestra = u?.rol === "root";
	// Al crear, el usuario se sugiere con el nombre (Néstor Castillo →
	// nestor.castillo) hasta que se escribe a mano.
	const [usuario, setUsuario] = useState(u?.usuario ?? "");
	const [aMano, setAMano] = useState(Boolean(u));
	const sugerir = (e: React.FormEvent<HTMLFormElement>) => {
		if (aMano) return;
		const f = new FormData(e.currentTarget);
		setUsuario(
			sugerirUsuario(
				String(f.get("nombre") ?? ""),
				String(f.get("apellido") ?? ""),
			),
		);
	};

	const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const f = new FormData(e.currentTarget);
		const r = usuarioSchema.safeParse({
			nombre: f.get("nombre"),
			apellido: f.get("apellido"),
			usuario: f.get("usuario"),
			email: f.get("email"),
			// El rol de la cuenta maestra no se elige: el servidor lo conserva.
			rol: maestra ? "admin" : (f.get("rol") ?? u?.rol),
		});
		setGeneral("");
		if (!r.success) {
			setErrores(erroresPorCampo(r.error.issues));
			return;
		}
		setErrores({});
		setOcupado(true);
		try {
			if (u) {
				await actualizar({
					data: {
						...r.data,
						id: u.id,
						estado: f.get("estado") === "bloqueado" ? "bloqueado" : "activo",
					},
				});
				await router.invalidate({ sync: true });
				onCerrar();
			} else {
				const creado = await crear({ data: r.data });
				// Sin respuesta: la sesión venció y ya va al login.
				if (!creado) return;
				await router.invalidate({ sync: true });
				onCreado(nombreDe(r.data), creado.contrasena);
			}
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};

	return (
		<Dialogo
			titulo={u ? `Editar a ${nombreDe(u)}` : "Nuevo usuario"}
			onCerrar={onCerrar}
		>
			<form className="cu-form" onSubmit={enviar} onInput={sugerir} noValidate>
				{general ? (
					<p className="cu-aviso err" role="alert">
						{general}
					</p>
				) : null}
				<div className="cu-par">
					<Campo
						etiqueta="Nombre"
						name="nombre"
						defaultValue={u?.nombre}
						autoComplete="off"
						error={errores.nombre}
					/>
					<Campo
						etiqueta="Apellido"
						name="apellido"
						defaultValue={u?.apellido}
						autoComplete="off"
						error={errores.apellido}
					/>
				</div>
				<Campo
					etiqueta="Usuario"
					name="usuario"
					value={usuario}
					onChange={(e) => {
						setAMano(true);
						setUsuario(e.currentTarget.value);
					}}
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					error={errores.usuario}
					ayuda="Con él entra; por ejemplo nestor.castillo."
				/>
				<Campo
					etiqueta="Correo (opcional)"
					name="email"
					type="email"
					defaultValue={u?.email ?? ""}
					autoComplete="off"
					error={errores.email}
					ayuda="Si lo tiene, también puede entrar con él."
				/>
				<div className="cu-par">
					<div className="cu-campo">
						<label htmlFor="u-rol">Rol</label>
						<select
							id="u-rol"
							name="rol"
							defaultValue={u?.rol ?? "lector"}
							disabled={esYo || maestra}
						>
							{maestra ? (
								<option value="root">{NOMBRE_ROL.root}</option>
							) : (
								ROLES_ASIGNABLES.map((r) => (
									<option key={r} value={r}>
										{NOMBRE_ROL[r]}
									</option>
								))
							)}
						</select>
					</div>
					{u ? (
						<div className="cu-campo">
							<label htmlFor="u-estado">Estado</label>
							<select
								id="u-estado"
								name="estado"
								defaultValue={u.estado}
								disabled={esYo}
							>
								<option value="activo">Activo</option>
								<option value="bloqueado">Bloqueado (no puede entrar)</option>
							</select>
						</div>
					) : null}
				</div>
				{maestra ? (
					<p className="cu-ayuda">
						La cuenta maestra no cambia de rol ni se bloquea.
					</p>
				) : esYo ? (
					<p className="cu-ayuda">
						No puedes cambiar tu propio rol ni bloquearte.
					</p>
				) : u ? (
					<p className="cu-ayuda">
						Bloquear cierra sus sesiones abiertas. Los usuarios no se borran: se
						bloquean.
						{u.propios.length
							? " Si pasa a administrador, sus permisos propios se quitan."
							: null}
					</p>
				) : (
					<p className="cu-ayuda">
						Al crearlo se genera una contraseña que verás una sola vez.
					</p>
				)}
				{/* Un select deshabilitado no se envía: el valor va oculto. */}
				{esYo && u ? (
					<>
						<input type="hidden" name="rol" value={u.rol} />
						<input type="hidden" name="estado" value={u.estado} />
					</>
				) : null}
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button type="submit" className="rp-pill cu-prim" disabled={ocupado}>
						{ocupado ? "Guardando…" : u ? "Guardar cambios" : "Crear usuario"}
					</button>
				</div>
			</form>
		</Dialogo>
	);
}

function Resetear({
	u,
	onCerrar,
	onHecho,
}: {
	u: FilaUsuario;
	onCerrar: () => void;
	onHecho: (contrasena: string) => void;
}) {
	const router = useRouter();
	const resetear = useServerFn(resetearContrasena);
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);
	return (
		<Dialogo titulo="Resetear contraseña" onCerrar={onCerrar}>
			<div className="cu-form">
				{general ? (
					<p className="cu-aviso err" role="alert">
						{general}
					</p>
				) : null}
				<p className="cu-txt">
					Se genera una contraseña nueva para <b>{nombreDe(u)}</b> y se cierran
					sus sesiones abiertas. La actual deja de servir.
				</p>
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button
						type="button"
						className="rp-pill cu-prim"
						disabled={ocupado}
						onClick={async () => {
							setOcupado(true);
							try {
								const hecho = await resetear({ data: { id: u.id } });
								// Sin respuesta: la sesión venció y ya va al login.
								if (!hecho) return;
								await router.invalidate({ sync: true });
								onHecho(hecho.contrasena);
							} catch (err) {
								setGeneral(mensajeError(err));
								setOcupado(false);
							}
						}}
					>
						{ocupado ? "Generando…" : "Generar contraseña nueva"}
					</button>
				</div>
			</div>
		</Dialogo>
	);
}

// La contraseña generada, una sola vez.
function Clave({
	nombre,
	contrasena,
	nuevo,
	onCerrar,
}: {
	nombre: string;
	contrasena: string;
	nuevo: boolean;
	onCerrar: () => void;
}) {
	const [copiada, setCopiada] = useState(false);
	return (
		<Dialogo
			titulo={nuevo ? "Usuario creado" : "Contraseña nueva"}
			onCerrar={onCerrar}
		>
			<div className="cu-form">
				<p className="cu-txt">
					Contraseña de <b>{nombre}</b>. Cópiala ahora:{" "}
					<b>no se vuelve a mostrar</b>. Entrégasela por un canal privado; podrá
					cambiarla en Mi perfil.
				</p>
				<div className="cu-clave">
					<code>{contrasena}</code>
					<button
						type="button"
						className="rp-pill"
						onClick={async () => {
							await navigator.clipboard.writeText(contrasena);
							setCopiada(true);
						}}
					>
						{copiada ? "Copiada" : "Copiar"}
					</button>
				</div>
				<div className="cu-botones">
					<button type="button" className="rp-pill cu-prim" onClick={onCerrar}>
						Listo
					</button>
				</div>
			</div>
		</Dialogo>
	);
}

// Cuántos permisos propios tiene, junto a su rol.
function Propios({ u }: { u: FilaUsuario }) {
	const n = u.propios.length;
	if (!n) return null;
	return (
		<small className="cu-propios">
			{n === 1 ? "1 permiso propio" : `${n} permisos propios`}
		</small>
	);
}

// Permisos de una persona: parte de los de su rol y se marca solo lo que cambia
// para ella. Dejar una casilla igual que el rol quita el permiso propio, así
// sigue al rol si este cambia. Se guarda todo junto con el botón.
function PermisosUsuario({
	u,
	rol,
	onCerrar,
}: {
	u: FilaUsuario;
	rol: PermisosRol;
	onCerrar: () => void;
}) {
	const router = useRouter();
	const guardar = useServerFn(guardarPermisosUsuario);
	const antes = mapaPropios(u.propios);
	const [propios, setPropios] = useState(antes);
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);

	const grupos = [
		{
			t: "Pestañas que ve",
			filas: PESTANAS.map((p) => ({
				permiso: p.id as string,
				t: p.t as string,
				delRol: rol.pestanas.includes(p.id),
			})),
		},
		{
			t: "Fechas en el reporte",
			filas: FECHAS_PERMISO.map((c) => ({
				permiso: permisoFecha(c),
				t: lbl(c),
				delRol: rol.fechas.includes(c),
			})),
		},
	];
	const sinPestanas = !grupos[0].filas.some(
		(f) => propios.get(f.permiso) ?? f.delRol,
	);
	const cambios = grupos
		.flatMap((g) => g.filas)
		.filter((f) => propios.get(f.permiso) !== antes.get(f.permiso))
		.map((f) => ({
			permiso: f.permiso,
			permitido: propios.get(f.permiso) ?? null,
		}));
	const quitarPropio = (permiso: string) =>
		setPropios((p) => new Map([...p].filter(([k]) => k !== permiso)));

	const enviar = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!cambios.length) return onCerrar();
		setGeneral("");
		setOcupado(true);
		try {
			const r = await guardar({ data: { id: u.id, cambios } });
			// Sin respuesta: la sesión venció y ya va al login.
			if (!r) return;
			await router.invalidate({ sync: true });
			onCerrar();
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};

	return (
		<Dialogo
			titulo={`Permisos de ${nombreDe(u)}`}
			clase="cu-dlg-perm"
			onCerrar={onCerrar}
		>
			<form className="cu-form" onSubmit={enviar}>
				<p className="cu-ayuda">
					Lo que cambies aquí vale solo para esta persona y manda sobre el rol{" "}
					{NOMBRE_ROL.lector}. Lo demás sigue al rol. Rige desde la siguiente
					página que abra.
				</p>
				<div className="cu-perm-lista">
					<table className="rp-table cu-matriz">
						<caption className="sr-only">
							Permisos de {nombreDe(u)}, comparados con los de su rol
						</caption>
						<thead>
							<tr>
								<th scope="col">Permiso</th>
								<th scope="col">Rol {NOMBRE_ROL.lector}</th>
								<th scope="col">Esta persona</th>
							</tr>
						</thead>
						{grupos.map((g) => (
							<tbody key={g.t}>
								<tr className="cu-grupo">
									<th scope="rowgroup" colSpan={3}>
										{g.t}
									</th>
								</tr>
								{g.filas.map((f) => {
									const propio = propios.has(f.permiso);
									const id = `perm-${f.permiso}`;
									return (
										<tr key={f.permiso} className={propio ? "cu-propio" : ""}>
											<th scope="row">
												<span className="cu-perm-nom">
													<label htmlFor={id}>{f.t}</label>
													{propio ? (
														<button
															type="button"
															className="rp-link"
															aria-label={`${f.t}: usar el del rol`}
															onClick={() => quitarPropio(f.permiso)}
														>
															Usar el del rol
														</button>
													) : null}
												</span>
											</th>
											<td>{f.delRol ? "Ve" : "No ve"}</td>
											<td>
												<input
													id={id}
													type="checkbox"
													checked={propios.get(f.permiso) ?? f.delRol}
													disabled={ocupado}
													aria-label={`${nombreDe(u)}: ve ${f.t}`}
													onChange={(e) => {
														const ve = e.target.checked;
														if (ve === f.delRol) quitarPropio(f.permiso);
														else
															setPropios((p) => new Map(p).set(f.permiso, ve));
													}}
												/>
											</td>
										</tr>
									);
								})}
							</tbody>
						))}
					</table>
				</div>
				{general || sinPestanas ? (
					<p className="cu-aviso err" role="alert">
						{general || MIN_PESTANAS}
					</p>
				) : null}
				<div className="cu-botones">
					{propios.size ? (
						<button
							type="button"
							className="rp-pill cu-perm-todo"
							disabled={ocupado}
							onClick={() => setPropios(new Map())}
						>
							Usar todo del rol
						</button>
					) : null}
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button
						type="submit"
						className="rp-pill cu-prim"
						disabled={ocupado || sinPestanas || !cambios.length}
					>
						{ocupado ? "Guardando…" : "Guardar permisos"}
					</button>
				</div>
			</form>
		</Dialogo>
	);
}

// "Permisos por rol": qué pestañas y qué fechas del reporte ve el lector. El
// administrador (y la cuenta maestra) ve todo; su columna no se edita. Cada
// casilla se guarda al marcarla y rige desde la siguiente página que abra el
// lector; el servidor es el que decide, la casilla solo lo configura.
function Permisos({
	lector,
	setLector,
}: {
	lector: PermisosRol;
	setLector: (p: PermisosRol) => void;
}) {
	const guardar = useServerFn(guardarPermisos);
	const releer = useServerFn(obtenerPermisos);
	const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
	const [ocupado, setOcupado] = useState(false);

	// Se manda solo lo que cambió, y la respuesta trae cómo quedó todo (también
	// lo que haya cambiado otro administrador). Si falla, se vuelve a leer lo
	// guardado en vez de restaurar la copia de esta página.
	const aplicar = async (
		cambios: CambioPermiso[],
		nuevo: PermisosRol,
		hecho: string,
	) => {
		const antes = lector;
		setLector(nuevo);
		setOcupado(true);
		setMsg(null);
		try {
			const r = await guardar({ data: { cambios } });
			// Sin respuesta: la sesión venció y ya va al login.
			if (!r) return;
			setLector(r.lector);
			setMsg({ t: `Guardado: ${hecho}` });
		} catch (e) {
			setMsg({ t: mensajeError(e), err: true });
			try {
				const r = await releer();
				setLector(r ? r.lector : antes);
			} catch {
				setLector(antes);
			}
		} finally {
			setOcupado(false);
		}
	};
	const cambiarPestana = (p: (typeof PESTANAS)[number], ve: boolean) =>
		aplicar(
			[{ permiso: p.id, permitido: ve }],
			{
				...lector,
				pestanas: ve
					? [...lector.pestanas, p.id]
					: lector.pestanas.filter((x) => x !== p.id),
			},
			`el lector ${ve ? "ahora ve" : "ya no ve"} ${p.t}.`,
		);
	// Una fecha, o todas (Todas · Ninguna van con todas, aunque esta página
	// ya las muestre así).
	const cambiarFechas = (cuales: readonly Col[], ve: boolean, hecho: string) =>
		aplicar(
			cuales.map((c) => ({ permiso: permisoFecha(c), permitido: ve })),
			{
				...lector,
				fechas: FECHAS_PERMISO.filter((c) =>
					cuales.includes(c) ? ve : lector.fechas.includes(c),
				),
			},
			hecho,
		);
	const nF = lector.fechas.length;
	const casillaAdmin = (que: string) => (
		<input
			type="checkbox"
			checked
			disabled
			aria-label={`${NOMBRE_ROL.admin}: ve ${que} (siempre)`}
		/>
	);

	return (
		<section className="cu-usuarios cu-permisos" aria-labelledby="permisos-t">
			<div className="cu-cab">
				<div>
					<h2 className="rp-h2" id="permisos-t">
						Permisos por rol
					</h2>
					<p className="rp-sub">
						Qué pestañas y qué fechas del reporte ve cada rol. Si un lector
						entra a una pestaña que no tiene, lo lleva a la primera que sí. Una
						fecha sin marcar no aparece en ninguna tabla, filtro, Excel ni
						ficha. Los cambios se guardan al marcar y rigen desde la siguiente
						página que abra. Los permisos propios de un usuario mandan sobre
						estos.
					</p>
				</div>
			</div>
			<div className="rp-tablewrap">
				<table className="rp-table cu-matriz">
					<caption className="sr-only">
						Permisos por rol: el lector ve {lector.pestanas.length} de{" "}
						{PESTANAS.length} pestañas y {nF} de {FECHAS_PERMISO.length} fechas
					</caption>
					<thead>
						<tr>
							<th scope="col">Permiso</th>
							<th scope="col">
								{NOMBRE_ROL.admin}
								<small>siempre todo</small>
							</th>
							<th scope="col">
								{NOMBRE_ROL.lector}
								<small>
									{lector.pestanas.length} de {PESTANAS.length} pestañas · {nF}{" "}
									de {FECHAS_PERMISO.length} fechas
								</small>
							</th>
						</tr>
					</thead>
					<tbody>
						<tr className="cu-grupo">
							<th scope="rowgroup" colSpan={3}>
								Pestañas que ve
							</th>
						</tr>
						{PESTANAS.map((p) => {
							const ve = lector.pestanas.includes(p.id);
							// La última que le queda no se puede quitar.
							const ultima = ve && lector.pestanas.length === 1;
							return (
								<tr key={p.id}>
									<th scope="row">{p.t}</th>
									<td>{casillaAdmin(p.t)}</td>
									<td>
										<input
											type="checkbox"
											checked={ve}
											disabled={ocupado || ultima}
											title={
												ultima
													? "El lector tiene que ver al menos una pestaña."
													: undefined
											}
											aria-label={`${NOMBRE_ROL.lector}: ve ${p.t}`}
											onChange={(e) => cambiarPestana(p, e.target.checked)}
										/>
									</td>
								</tr>
							);
						})}
					</tbody>
					<tbody>
						<tr className="cu-grupo">
							<th scope="rowgroup" colSpan={2}>
								Fechas en el reporte
								<small>Solicitudes y Reportes</small>
							</th>
							<td className="cu-todas">
								<button
									type="button"
									className="rp-link"
									disabled={ocupado || nF === FECHAS_PERMISO.length}
									onClick={() =>
										cambiarFechas(
											FECHAS_PERMISO,
											true,
											"el lector ve todas las fechas.",
										)
									}
								>
									Todas
								</button>
								<span aria-hidden="true"> · </span>
								<button
									type="button"
									className="rp-link"
									disabled={ocupado || nF === 0}
									onClick={() =>
										cambiarFechas(
											FECHAS_PERMISO,
											false,
											"el lector no ve fechas.",
										)
									}
								>
									Ninguna
								</button>
							</td>
						</tr>
						{FECHAS_PERMISO.map((c) => {
							const ve = lector.fechas.includes(c);
							return (
								<tr key={c}>
									<th scope="row">{lbl(c)}</th>
									<td>{casillaAdmin(lbl(c))}</td>
									<td>
										<input
											type="checkbox"
											checked={ve}
											disabled={ocupado}
											aria-label={`${NOMBRE_ROL.lector}: ve ${lbl(c)}`}
											onChange={(e) =>
												cambiarFechas(
													[c],
													e.target.checked,
													`el lector ${e.target.checked ? "ahora ve" : "ya no ve"} ${lbl(c)}.`,
												)
											}
										/>
									</td>
								</tr>
							);
						})}
						{nF === 0 ? (
							<tr className="cu-nota">
								<td colSpan={3}>
									Sin fechas marcadas, el lector no ve ninguna columna de fecha.
								</td>
							</tr>
						) : null}
					</tbody>
				</table>
			</div>
			<p
				className={msg ? `cu-aviso ${msg.err ? "err" : "ok"}` : "sr-only"}
				role={msg?.err ? "alert" : "status"}
			>
				{msg?.t ?? ""}
			</p>
		</section>
	);
}
