// Permisos del lector en la pantalla Usuarios: los de su rol (tabla al final) y
// los de una persona (diálogo), sobre el mismo catálogo (GRUPOS_PERMISO). El
// administrador y la cuenta maestra ven todo y no se configuran. El servidor es
// el que decide; aquí solo se marca.

import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
	type CambioPermiso,
	GRUPOS_PERMISO,
	IDS_PERMISO,
	MIN_PESTANAS,
	mapaPropios,
	NOMBRE_ROL,
	permisosDe,
	permisosVigentes,
	sinEfecto,
	tienePermiso,
} from "#/lib/cuenta";
import {
	type FilaUsuario,
	guardarPermisos,
	guardarPermisosUsuario,
	obtenerPermisos,
} from "#/server/usuarios";
import { Dialogo, mensajeError, nombreDe } from "./Cuenta";

const LECTOR = NOMBRE_ROL.lector;

// "Todos · Ninguno" va solo en los datos: en una pestaña basta con no verla.
const DATOS = GRUPOS_PERMISO.filter((g) => g.id === "datos").flatMap((g) =>
	g.permisos.map((p) => p.id),
);

// Cuántos permisos propios tiene, junto a su rol.
export function Propios({ u }: { u: FilaUsuario }) {
	const n = u.propios.length;
	if (!n) return null;
	return (
		<small className="cu-propios">
			{n === 1 ? "1 permiso propio" : `${n} permisos propios`}
		</small>
	);
}

// "Permisos por rol". Cada casilla se guarda al marcarla y rige desde la
// siguiente página que abra el lector. `ocultas`: los permisos que no tiene.
export function Permisos({
	ocultas,
	setOcultas,
}: {
	ocultas: string[];
	setOcultas: (o: string[]) => void;
}) {
	const guardar = useServerFn(guardarPermisos);
	const releer = useServerFn(obtenerPermisos);
	const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
	const [ocupado, setOcupado] = useState(false);
	const tiene = tienePermiso(ocultas);
	const con = (ids: readonly string[], ve: boolean) =>
		ve
			? ocultas.filter((o) => !ids.includes(o))
			: [...new Set([...ocultas, ...ids])];

	// Se manda solo lo que cambió, y la respuesta trae cómo quedó todo (también
	// lo que haya cambiado otro administrador). Si falla, se vuelve a leer lo
	// guardado en vez de restaurar la copia de esta página.
	const aplicar = async (ids: string[], ve: boolean, hecho: string) => {
		const antes = ocultas;
		const cambios: CambioPermiso[] = ids.map((permiso) => ({
			permiso,
			permitido: ve,
		}));
		setOcultas(con(ids, ve));
		setOcupado(true);
		setMsg(null);
		try {
			const r = await guardar({ data: { cambios } });
			// Sin respuesta: la sesión venció y ya va al login.
			if (!r) return;
			setOcultas(r.lector);
			setMsg({ t: `Guardado: ${hecho}` });
		} catch (e) {
			setMsg({ t: mensajeError(e), err: true });
			try {
				const r = await releer();
				setOcultas(r ? r.lector : antes);
			} catch {
				setOcultas(antes);
			}
		} finally {
			setOcupado(false);
		}
	};
	const vigentes = permisosVigentes(tiene).length;
	const nDatos = DATOS.filter(tiene).length;

	return (
		<section className="cu-usuarios cu-permisos" aria-labelledby="permisos-t">
			<div className="cu-cab">
				<div>
					<h2 className="rp-h2" id="permisos-t">
						Permisos por rol
					</h2>
					<p className="rp-sub">
						Qué ve y qué puede usar cada rol. Los cambios se guardan al marcar y
						rigen desde la siguiente página que abra. Los permisos propios de un
						usuario mandan sobre estos.
					</p>
				</div>
			</div>
			<div className="rp-tablewrap">
				<table className="rp-table cu-matriz">
					<caption className="sr-only">
						Permisos por rol: el lector tiene {vigentes} de {IDS_PERMISO.length}
					</caption>
					<thead>
						<tr>
							<th scope="col">Permiso</th>
							<th scope="col">
								{NOMBRE_ROL.admin}
								<small>siempre todo</small>
							</th>
							<th scope="col">
								{LECTOR}
								<small>
									{vigentes} de {IDS_PERMISO.length} permisos
								</small>
							</th>
						</tr>
					</thead>
					{GRUPOS_PERMISO.map((g) => (
						<tbody key={g.id}>
							<tr className="cu-grupo">
								<th scope="rowgroup" colSpan={g.id === "datos" ? 2 : 3}>
									{g.t}
								</th>
								{g.id === "datos" ? (
									<td className="cu-todas">
										<button
											type="button"
											className="rp-link"
											disabled={ocupado || nDatos === DATOS.length}
											onClick={() =>
												aplicar(DATOS, true, "el lector ve todos los datos.")
											}
										>
											Todos
										</button>
										<span aria-hidden="true"> · </span>
										<button
											type="button"
											className="rp-link"
											disabled={ocupado || nDatos === 0}
											onClick={() =>
												aplicar(DATOS, false, "el lector no ve esos datos.")
											}
										>
											Ninguno
										</button>
									</td>
								) : null}
							</tr>
							{g.permisos.map((p) => {
								const ve = tiene(p.id);
								const motivo = ve ? sinEfecto(p.id, tiene) : null;
								// La última pestaña que le queda no se puede quitar.
								const ultima =
									ve &&
									!motivo &&
									!permisosDe("lector", con([p.id], false)).pestanas.length;
								const nombre = `${g.t}, ${p.t}`;
								return (
									<tr key={p.id} className={motivo ? "cu-sin" : undefined}>
										<th scope="row">
											<label htmlFor={`rol-${p.id}`}>{p.t}</label>
											{motivo ? <small>{motivo}</small> : null}
										</th>
										<td>
											<input
												type="checkbox"
												checked
												disabled
												aria-label={`${NOMBRE_ROL.admin}: ${nombre} (siempre)`}
											/>
										</td>
										<td>
											<input
												id={`rol-${p.id}`}
												type="checkbox"
												checked={ve}
												disabled={ocupado || ultima}
												title={ultima ? MIN_PESTANAS : undefined}
												aria-label={`${LECTOR}: ${nombre}`}
												onChange={(e) =>
													aplicar(
														[p.id],
														e.target.checked,
														`${nombre}, ${e.target.checked ? "permitido" : "quitado"} al lector.`,
													)
												}
											/>
										</td>
									</tr>
								);
							})}
						</tbody>
					))}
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

// Permisos de una persona: parte de los de su rol y se marca solo lo que cambia
// para ella. Dejar una casilla igual que el rol quita el permiso propio, así
// sigue al rol si este cambia. Se guarda todo junto con el botón.
export function PermisosUsuario({
	u,
	ocultas,
	onCerrar,
}: {
	u: FilaUsuario;
	// Los permisos que su rol no tiene.
	ocultas: string[];
	onCerrar: () => void;
}) {
	const router = useRouter();
	const guardar = useServerFn(guardarPermisosUsuario);
	const antes = mapaPropios(u.propios);
	const [propios, setPropios] = useState(antes);
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);

	const lista = [...propios].map(([permiso, permitido]) => ({
		permiso,
		permitido,
	}));
	const delRol = tienePermiso(ocultas);
	const tiene = tienePermiso(ocultas, lista);
	const sinPestanas = !permisosDe("lector", ocultas, lista).pestanas.length;
	const cambios = IDS_PERMISO.filter(
		(id) => propios.get(id) !== antes.get(id),
	).map((permiso) => ({
		permiso,
		permitido: propios.get(permiso) ?? null,
	}));
	const quitarPropio = (permiso: string) =>
		setPropios((p) => new Map([...p].filter(([k]) => k !== permiso)));

	const enviar = async (e: React.FormEvent) => {
		e.preventDefault();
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
					{LECTOR}. Lo demás sigue al rol. Rige desde la siguiente página que
					abra.
				</p>
				<div className="cu-perm-lista">
					<table className="rp-table cu-matriz">
						<caption className="sr-only">
							Permisos de {nombreDe(u)}, comparados con los de su rol
						</caption>
						<thead>
							<tr>
								<th scope="col">Permiso</th>
								<th scope="col">Rol {LECTOR}</th>
								<th scope="col">Esta persona</th>
							</tr>
						</thead>
						{GRUPOS_PERMISO.map((g) => (
							<tbody key={g.id}>
								<tr className="cu-grupo">
									<th scope="rowgroup" colSpan={3}>
										{g.t}
									</th>
								</tr>
								{g.permisos.map((p) => {
									const propio = propios.has(p.id);
									const ve = tiene(p.id);
									const motivo = ve ? sinEfecto(p.id, tiene) : null;
									const id = `perm-${p.id}`;
									return (
										<tr
											key={p.id}
											className={`${propio ? "cu-propio" : ""}${motivo ? " cu-sin" : ""}`}
										>
											<th scope="row">
												<span className="cu-perm-nom">
													<label htmlFor={id}>{p.t}</label>
													{propio ? (
														<button
															type="button"
															className="rp-link"
															aria-label={`${g.t}, ${p.t}: usar el del rol`}
															onClick={() => quitarPropio(p.id)}
														>
															Usar el del rol
														</button>
													) : null}
												</span>
												{motivo ? <small>{motivo}</small> : null}
											</th>
											<td>{delRol(p.id) ? "Sí" : "No"}</td>
											<td>
												<input
													id={id}
													type="checkbox"
													checked={ve}
													disabled={ocupado}
													aria-label={`${nombreDe(u)}: ${g.t}, ${p.t}`}
													onChange={(e) => {
														const si = e.target.checked;
														if (si === delRol(p.id)) quitarPropio(p.id);
														else setPropios((x) => new Map(x).set(p.id, si));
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
