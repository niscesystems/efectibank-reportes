// Piezas de la cuenta: menú del usuario en el encabezado (Mi perfil, Usuarios y
// roles para quien los gestiona, Cerrar sesión), el marco de las pantallas de cuenta (mismo
// encabezado que la reportería, sin panel de filtros) y los campos de los
// formularios. Clases cu-* en reporteria-app.css, con los colores del original.

import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState } from "react";
import type { Col } from "#/lib/balas";
import type { Permiso } from "#/lib/constants";
import { GESTION, PESTANAS } from "#/lib/cuenta";
import { cerrarSesion, cerrarVista } from "#/server/sesion";
import { BotonCabecera } from "./Cabecera";
import { sinDefectos } from "./Marco";

const sesionApi = getRouteApi("/_sesion");

export const useUsuario = () => sesionApi.useLoaderData().usuario;

// Si tiene un permiso: `const puede = usePuede(); puede(Permiso.TAREAS_VER)`.
export function usePuede() {
	const { permisos } = useUsuario();
	return (p: Permiso) => permisos.includes(p);
}

// De las columnas con permiso (fechas y Tareas), las que puede ver. El servidor
// ya manda vacías las otras; esto es para no mostrar sus columnas ni botones.
export function useColumnas(): Col[] {
	return useUsuario().columnas;
}

const iniciales = (n: string, a: string) =>
	`${n.trim()[0] ?? ""}${a.trim()[0] ?? ""}`.toUpperCase();

export function MenuUsuario() {
	const { usuario: u } = sesionApi.useLoaderData();
	const router = useRouter();
	const salir = useServerFn(cerrarSesion);
	const id = useId();
	const boton = useRef<HTMLButtonElement>(null);
	const caja = useRef<HTMLDivElement>(null);

	// Al abrir, se alinea con el borde derecho del botón.
	const ubicar = (e: React.ToggleEvent<HTMLDivElement>) => {
		const b = boton.current?.getBoundingClientRect();
		const c = caja.current;
		if (e.newState !== "open" || !b || !c) return;
		c.style.top = `${b.bottom + 8}px`;
		c.style.right = `${Math.max(8, window.innerWidth - b.right)}px`;
	};
	const cerrar = () => caja.current?.hidePopover();

	return (
		<div className="cu-menu">
			<button
				type="button"
				className="cu-yo"
				ref={boton}
				popoverTarget={id}
				aria-label={`Tu cuenta: ${u.nombre} ${u.apellido}`}
			>
				<span className="cu-ini" aria-hidden="true">
					{iniciales(u.nombre, u.apellido)}
				</span>
				<span className="cu-nom">{u.nombre}</span>
			</button>
			<div
				id={id}
				popover="auto"
				className="cu-pop"
				ref={caja}
				onBeforeToggle={ubicar}
			>
				<div className="cu-quien">
					<b>
						{u.nombre} {u.apellido}
					</b>
					<span className="cu-dato">{u.usuario ?? u.email}</span>
					<span className="cu-rol">{u.rolNombre}</span>
				</div>
				<Link to="/perfil" className="cu-op" onClick={cerrar}>
					Mi perfil y contraseña
				</Link>
				{GESTION.some((f) => u.permisos.includes(f)) ? (
					<Link to="/usuarios" className="cu-op" onClick={cerrar}>
						Usuarios y roles
					</Link>
				) : null}
				<button
					type="button"
					className="cu-op cu-salir"
					onClick={async () => {
						cerrar();
						await salir();
						await router.navigate({ to: "/login" });
						await router.invalidate();
					}}
				>
					Cerrar sesión
				</button>
			</div>
		</div>
	);
}

// En la vista previa: de quién es y cómo salir, siempre a la vista. Entrar y
// salir recargan la página, para que no quede nada leído con otros permisos.
export function BarraVista() {
	const u = useUsuario();
	const cerrar = useServerFn(cerrarVista);
	const [ocupado, setOcupado] = useState(false);
	const [error, setError] = useState("");
	if (!u.vista) return null;
	return (
		<section className="rp vp" aria-label="Vista previa">
			<p>
				Ves la web como <b>{nombreDe(u)}</b>, rol {u.rolNombre}.{" "}
				<span role={error ? "alert" : undefined}>
					{error || "Nada de lo que hagas se guarda."}
				</span>
			</p>
			<button
				type="button"
				disabled={ocupado}
				onClick={async () => {
					setOcupado(true);
					setError("");
					try {
						await cerrar();
						window.location.assign(
							`/usuarios?rol=${encodeURIComponent(u.rol)}`,
						);
					} catch (e) {
						setError(mensajeError(e));
						setOcupado(false);
					}
				}}
			>
				{ocupado ? "Saliendo…" : "Salir de la vista previa"}
			</button>
		</section>
	);
}

// Encabezado de la reportería (logo, título, pestañas) para Mi perfil y
// Usuarios, que no son pestañas del original.
export function MarcoCuenta({
	subtitulo,
	children,
}: {
	subtitulo: string;
	children: React.ReactNode;
}) {
	const { usuario } = sesionApi.useLoaderData();
	return (
		<div className="rp mov">
			<header className="rp-head cab" id="encabezado">
				<div className="rp-wrap">
					<div className="rp-top">
						<div className="rp-logo">
							<img
								src="/efectibank.png"
								alt="Efectibank"
								width={149}
								height={28}
							/>
						</div>
						<span className="rp-src" />
						<MenuUsuario />
					</div>
					<div className="rp-title">
						<div>
							<h1>Sistematización y Herramientas</h1>
							<p>{subtitulo}</p>
						</div>
					</div>
					<div className="rp-tabsrow">
						<nav className="rp-tabs" id="pestanas" aria-label="Pestañas">
							{PESTANAS.filter((p) => usuario.pestanas.includes(p.id)).map(
								(p) => (
									<Link
										key={p.id}
										to={p.to}
										search={sinDefectos}
										className="rp-pill"
									>
										{p.t}
									</Link>
								),
							)}
						</nav>
						<BotonCabecera />
					</div>
				</div>
			</header>
			<main className="cu-main" id="contenido">
				<div className="rp-wrap">{children}</div>
			</main>
		</div>
	);
}

export function Campo({
	etiqueta,
	error,
	ayuda,
	...input
}: {
	etiqueta: string;
	error?: string;
	ayuda?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
	const id = useId();
	const desc = error ? `${id}-e` : ayuda ? `${id}-a` : undefined;
	return (
		<div className="cu-campo">
			<label htmlFor={id}>{etiqueta}</label>
			<input
				id={id}
				aria-invalid={error ? true : undefined}
				aria-describedby={desc}
				{...input}
			/>
			{error ? (
				<p className="cu-err" id={`${id}-e`}>
					{error}
				</p>
			) : ayuda ? (
				<p className="cu-ayuda" id={`${id}-a`}>
					{ayuda}
				</p>
			) : null}
		</div>
	);
}

// Errores de un safeParse de Zod, por campo (el primero de cada uno).
export function erroresPorCampo(
	issues: { path: PropertyKey[]; message: string }[],
) {
	const r: Record<string, string> = {};
	for (const i of issues) {
		const k = String(i.path[0] ?? "");
		r[k] ??= i.message;
	}
	return r;
}

export const mensajeError = (e: unknown) =>
	e instanceof Error && e.message
		? e.message
		: "No se pudo completar. Vuelve a intentarlo.";

// <dialog> modal: Escape o "Cancelar" lo cierran.
export function Dialogo({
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

export const nombreDe = (u: { nombre: string; apellido: string }) =>
	`${u.nombre} ${u.apellido}`;
