// Los diálogos de la pantalla Usuarios: crear y editar usuarios y roles, la
// contraseña generada y las confirmaciones.

import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { isoDMY } from "#/lib/balas";
import { rolNombreSchema, sugerirUsuario, usuarioSchema } from "#/lib/cuenta";
import {
	actualizarUsuario,
	crearRol,
	crearUsuario,
	type FilaRol,
	type FilaUsuario,
	renombrarRol,
} from "#/server/usuarios";
import {
	Campo,
	Dialogo,
	erroresPorCampo,
	mensajeError,
	nombreDe,
} from "./Cuenta";

export function FormUsuario({
	u,
	esYo,
	roles,
	rolInicial,
	onCerrar,
	onCreado,
}: {
	u: FilaUsuario | null;
	// Los que puede asignar quien edita.
	roles: FilaRol[];
	// Para uno nuevo: el que está abierto en la pantalla.
	rolInicial: string;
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
	const [rol, setRol] = useState(u?.rol ?? rolInicial);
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
			// Uno deshabilitado (el propio, la cuenta maestra) no se envía: se queda.
			rol: f.get("rol") ?? u?.rol,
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
				<div className="cu-campo">
					<label htmlFor="u-rol">Rol</label>
					<select
						id="u-rol"
						name="rol"
						value={rol}
						onChange={(e) => setRol(e.target.value)}
						disabled={esYo || maestra}
					>
						{maestra ? (
							<option value="root">Cuenta maestra</option>
						) : (
							roles.map((r) => (
								<option key={r.id} value={r.id}>
									{r.nombre}
								</option>
							))
						)}
					</select>
				</div>
				<p className="cu-ayuda">
					{!u
						? "Al crearlo se genera una contraseña que verás una sola vez."
						: maestra
							? "La cuenta maestra no cambia de rol ni se bloquea."
							: esYo
								? "No puedes cambiar tu propio rol."
								: rol !== u.rol && u.propios.length
									? "Al cambiar de rol pierde sus permisos personalizados y empieza con los del nuevo."
									: `Creado el ${isoDMY(u.creadoEn.slice(0, 10))}. ${
											u.sesiones === 1
												? "Tiene 1 sesión abierta."
												: u.sesiones
													? `Tiene ${u.sesiones} sesiones abiertas.`
													: "No tiene sesiones abiertas."
										}`}
				</p>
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

// Un diálogo de "¿seguro?": explica qué pasa y lo hace con su botón.
export function Confirmar({
	titulo,
	boton,
	ocupado: haciendo,
	hacer,
	onCerrar,
	children,
}: {
	titulo: string;
	// Sin botón no hay nada que confirmar: solo explica por qué no se puede.
	boton?: string;
	ocupado?: string;
	hacer?: () => Promise<void>;
	onCerrar: () => void;
	children: React.ReactNode;
}) {
	const [error, setError] = useState("");
	const [ocupado, setOcupado] = useState(false);
	return (
		<Dialogo titulo={titulo} onCerrar={onCerrar}>
			<div className="cu-form">
				{error ? (
					<p className="cu-aviso err" role="alert">
						{error}
					</p>
				) : null}
				<p className="cu-txt">{children}</p>
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						{hacer ? "Cancelar" : "Entendido"}
					</button>
					{hacer ? (
						<button
							type="button"
							className="rp-pill cu-prim"
							disabled={ocupado}
							onClick={async () => {
								setError("");
								setOcupado(true);
								try {
									await hacer();
								} catch (err) {
									setError(mensajeError(err));
									setOcupado(false);
								}
							}}
						>
							{ocupado ? haciendo : boton}
						</button>
					) : null}
				</div>
			</div>
		</Dialogo>
	);
}

// Crear un rol (con una copia de los permisos de otro) o cambiarle el nombre.
export function FormRol({
	rol,
	roles,
	desde,
	onCerrar,
	onCreado,
}: {
	rol: FilaRol | null;
	// Los que puede copiar quien crea.
	roles: FilaRol[];
	desde: string;
	onCerrar: () => void;
	onCreado: (id: string) => void;
}) {
	const router = useRouter();
	const crear = useServerFn(crearRol);
	const renombrar = useServerFn(renombrarRol);
	const [error, setError] = useState("");
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);

	const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const f = new FormData(e.currentTarget);
		const nombre = rolNombreSchema.shape.nombre.safeParse(f.get("nombre"));
		setGeneral("");
		setError(nombre.error?.issues[0]?.message ?? "");
		if (!nombre.success) return;
		setOcupado(true);
		try {
			if (rol) {
				await renombrar({ data: { id: rol.id, nombre: nombre.data } });
				await router.invalidate({ sync: true });
				onCerrar();
			} else {
				const r = await crear({
					data: { nombre: nombre.data, desde: String(f.get("desde")) },
				});
				// Sin respuesta: la sesión venció y ya va al login.
				if (r) onCreado(r.id);
			}
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};

	return (
		<Dialogo
			titulo={rol ? `Cambiar nombre de ${rol.nombre}` : "Nuevo rol"}
			onCerrar={onCerrar}
		>
			<form className="cu-form" onSubmit={enviar} noValidate>
				{general ? (
					<p className="cu-aviso err" role="alert">
						{general}
					</p>
				) : null}
				<Campo
					etiqueta="Nombre del rol"
					name="nombre"
					defaultValue={rol?.nombre}
					autoComplete="off"
					error={error}
					ayuda={rol ? undefined : "Por ejemplo Gerencia o Producción."}
				/>
				{rol ? null : (
					<div className="cu-campo">
						<label htmlFor="r-desde">Empezar con los permisos de</label>
						<select id="r-desde" name="desde" defaultValue={desde}>
							{roles.map((r) => (
								<option key={r.id} value={r.id}>
									{r.nombre}
								</option>
							))}
						</select>
						<p className="cu-ayuda">
							Es una copia: después marcas y desmarcas sin afectar a ese rol.
						</p>
					</div>
				)}
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button type="submit" className="rp-pill cu-prim" disabled={ocupado}>
						{ocupado ? "Guardando…" : rol ? "Cambiar nombre" : "Crear rol"}
					</button>
				</div>
			</form>
		</Dialogo>
	);
}

// La contraseña generada, una sola vez.
export function Clave({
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
