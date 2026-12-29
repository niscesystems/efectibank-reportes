// Permisos en la pantalla Usuarios: los de un rol (casillas por grupo, se guardan
// al marcar) y los de una persona (diálogo), sobre el mismo catálogo
// (GRUPOS_PERMISO). El servidor es el que decide; aquí solo se marca.

import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import type { Permiso } from "#/lib/constants";
import {
	copiaPermisos,
	esAdmin,
	GRUPOS_PERMISO,
	type GrupoPermisos,
	IDS_PERMISO,
	MIN_PESTANAS,
	permisosDe,
	permisosVigentes,
	sinEfecto,
	tienePermiso,
} from "#/lib/cuenta";
import {
	type FilaRol,
	type FilaUsuario,
	guardarPermisos,
	guardarPermisosUsuario,
} from "#/server/usuarios";
import { Dialogo, mensajeError, nombreDe, useUsuario } from "./Cuenta";

const NO_LO_TIENES = "Tú no lo tienes, así que no lo puedes dar.";

// Cuántos permisos del catálogo rigen para un rol.
export const cuantosPermisos = (rol: FilaRol) =>
	permisosVigentes(esAdmin(rol.id) ? () => true : tienePermiso(rol.permisos))
		.length;

// Los permisos de un rol. Cada casilla se guarda al marcarla y rige desde la
// siguiente página que abra cada persona. Se puede marcar varias seguidas: se
// ven al instante y se guardan en orden. `editable`: si quien mira los cambia.
export function PermisosRol({
	rol,
	editable,
}: {
	rol: FilaRol;
	editable: boolean;
}) {
	const router = useRouter();
	const yo = useUsuario();
	const guardar = useServerFn(guardarPermisos);
	// Lo marcado que todavía no volvió del servidor, encima de lo guardado.
	const [marcados, setMarcados] = useState<ReadonlyMap<Permiso, boolean>>(
		new Map(),
	);
	const [aviso, setAviso] = useState<{
		grupo: string;
		t: string;
		err?: boolean;
	} | null>(null);
	const cola = useRef({ n: 0, fin: Promise.resolve() });

	const guardado = esAdmin(rol.id) ? () => true : tienePermiso(rol.permisos);
	const tiene = (id: Permiso) => marcados.get(id) ?? guardado(id);
	const vigentes = new Set(permisosVigentes(tiene));

	const aplicar = (grupo: string, ids: Permiso[], ve: boolean) => {
		const luego = new Map(marcados);
		for (const id of ids) luego.set(id, ve);
		const conCambio = (id: Permiso) => luego.get(id) ?? guardado(id);
		if (!ve && !IDS_PERMISO.some((id) => esPestanaVigente(id, conCambio))) {
			setAviso({ grupo, t: MIN_PESTANAS, err: true });
			return;
		}
		setMarcados(luego);
		setAviso({ grupo, t: "Guardando…" });
		const c = cola.current;
		c.n++;
		c.fin = c.fin.then(async () => {
			let error = "";
			try {
				await guardar({
					data: {
						rol: rol.id,
						cambios: ids.map((permiso) => ({ permiso, permitido: ve })),
					},
				});
			} catch (e) {
				error = mensajeError(e);
			}
			c.n--;
			if (error) setAviso({ grupo, t: error, err: true });
			// Con el último guardado se vuelve a leer todo: también lo que haya
			// cambiado otra persona, y si algo falló, vuelve a como estaba.
			if (c.n) return;
			await router.invalidate({ sync: true });
			if (c.n) return;
			setMarcados(new Map());
			if (!error) setAviso((a) => (a?.err ? a : { grupo, t: "Guardado" }));
		});
	};

	return (
		<div className="ur-permisos">
			{GRUPOS_PERMISO.map((g) => {
				const ids = g.permisos.map((p) => p.id);
				const n = ids.filter((id) => vigentes.has(id)).length;
				const faltan = ids.filter(
					(id) => !tiene(id) && yo.permisos.includes(id),
				);
				return (
					<fieldset key={g.id} className="ur-grupo">
						<legend className="sr-only">{g.t}</legend>
						<div className="ur-grupo-t">
							<b aria-hidden="true">{g.t}</b>
							<small>
								{n} de {ids.length}
							</small>
							{/* Solo en los datos: en una pestaña basta con no verla. */}
							{g.id === "datos" && editable ? (
								<button
									type="button"
									className="rp-link"
									onClick={() =>
										aplicar(
											g.id,
											faltan.length ? faltan : ids,
											faltan.length > 0,
										)
									}
								>
									{faltan.length ? "Marcar todos" : "Quitar todos"}
								</button>
							) : null}
							<span
								className={`ur-aviso${aviso?.err ? " err" : ""}`}
								role={aviso?.err ? "alert" : "status"}
							>
								{aviso?.grupo === g.id ? aviso.t : null}
							</span>
						</div>
						<div className="ur-casillas">
							{g.permisos.map((p) => (
								<Casilla
									key={p.id}
									p={p}
									ve={tiene(p.id)}
									motivo={
										tiene(p.id)
											? sinEfecto(p.id, tiene)
											: editable && !yo.permisos.includes(p.id)
												? NO_LO_TIENES
												: null
									}
									bloqueada={
										!editable || (!tiene(p.id) && !yo.permisos.includes(p.id))
									}
									onCambio={(ve) => aplicar(g.id, [p.id], ve)}
								/>
							))}
						</div>
					</fieldset>
				);
			})}
		</div>
	);
}

// Si `id` es una pestaña que se vería con esos permisos.
const esPestanaVigente = (id: Permiso, tiene: (id: Permiso) => boolean) =>
	GRUPOS_PERMISO.some((g) => g.id === id) && tiene(id) && !sinEfecto(id, tiene);

function Casilla({
	p,
	ve,
	motivo,
	bloqueada,
	onCambio,
}: {
	p: GrupoPermisos["permisos"][number];
	ve: boolean;
	// Por qué no hace efecto o no se puede marcar.
	motivo: string | null;
	bloqueada: boolean;
	onCambio: (ve: boolean) => void;
}) {
	return (
		<label className={`ur-casilla${motivo ? " sin" : ""}`}>
			<input
				type="checkbox"
				checked={ve}
				disabled={bloqueada}
				onChange={(e) => onCambio(e.target.checked)}
			/>
			<span>
				{p.t}
				{motivo ? <small>{motivo}</small> : null}
			</span>
		</label>
	);
}

// Permisos de una persona: sigue a su rol o tiene los suyos. Al personalizar se
// parte de una copia de los del rol, y desde ahí los cambios del rol no le
// llegan. Se guarda todo junto con el botón.
export function PermisosUsuario({
	u,
	rol,
	onCerrar,
}: {
	u: FilaUsuario;
	rol: FilaRol;
	onCerrar: () => void;
}) {
	const router = useRouter();
	const guardar = useServerFn(guardarPermisosUsuario);
	const yo = useUsuario();
	const delRol = tienePermiso(rol.permisos);
	const eraPersonal = u.propios.length > 0;
	const antes = tienePermiso(rol.permisos, u.propios);
	const [personal, setPersonal] = useState(eraPersonal);
	// Su copia: la guardada o, si seguía al rol, la del rol en este momento.
	const [suyos, setSuyos] = useState(
		() => new Set<Permiso>(IDS_PERMISO.filter(antes)),
	);
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);

	const tiene = personal ? (id: Permiso) => suyos.has(id) : delRol;
	const sinPestanas =
		personal && !permisosDe(rol.id, [], copiaPermisos(suyos)).pestanas.length;
	const cambio =
		personal !== eraPersonal ||
		(personal && IDS_PERMISO.some((id) => suyos.has(id) !== antes(id)));

	const enviar = async (e: React.FormEvent) => {
		e.preventDefault();
		setGeneral("");
		setOcupado(true);
		try {
			const r = await guardar({
				data: { id: u.id, permitidos: personal ? [...suyos] : null },
			});
			// Sin respuesta: la sesión venció y ya va al login.
			if (!r) return;
			await router.invalidate({ sync: true });
			onCerrar();
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};
	const modo = (valor: boolean, titulo: string, detalle: string) => (
		<label className="cu-modo">
			<input
				type="radio"
				name="modo"
				checked={personal === valor}
				disabled={ocupado}
				onChange={() => setPersonal(valor)}
			/>
			<span>
				<b>{titulo}</b>
				<small>{detalle}</small>
			</span>
		</label>
	);

	return (
		<Dialogo
			titulo={`Permisos de ${nombreDe(u)}`}
			clase="cu-dlg-perm"
			onCerrar={onCerrar}
		>
			<form className="cu-form" onSubmit={enviar}>
				<fieldset className="cu-modos">
					<legend className="sr-only">De dónde salen sus permisos</legend>
					{modo(
						false,
						`Los del rol ${rol.nombre}`,
						"Si el rol cambia, también cambian los suyos.",
					)}
					{modo(
						true,
						"Personalizados",
						"Solo de esta persona. Los cambios del rol no le afectan.",
					)}
				</fieldset>
				<div className="cu-perm-lista">
					<table className="rp-table cu-matriz">
						<caption className="sr-only">
							Permisos de {nombreDe(u)}, comparados con los de su rol
						</caption>
						<thead>
							<tr>
								<th scope="col">Permiso</th>
								<th scope="col">Rol {rol.nombre}</th>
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
									const ve = tiene(p.id);
									// Un permiso que quien edita no tiene no se puede dar.
									const ajeno = !ve && !yo.permisos.includes(p.id);
									const motivo = ve
										? sinEfecto(p.id, tiene)
										: ajeno && personal
											? NO_LO_TIENES
											: null;
									const id = `perm-${p.id}`;
									return (
										<tr
											key={p.id}
											className={`${ve !== delRol(p.id) ? "cu-propio" : ""}${motivo ? " cu-sin" : ""}`}
										>
											<th scope="row">
												<label htmlFor={id}>{p.t}</label>
												{motivo ? <small>{motivo}</small> : null}
											</th>
											<td>{delRol(p.id) ? "Sí" : "No"}</td>
											<td>
												<input
													id={id}
													type="checkbox"
													checked={ve}
													disabled={ocupado || !personal || ajeno}
													aria-label={`${nombreDe(u)}: ${g.t}, ${p.t}`}
													onChange={(e) => {
														const si = e.target.checked;
														setSuyos((s) => {
															const n = new Set(s);
															if (si) n.add(p.id);
															else n.delete(p.id);
															return n;
														});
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
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button
						type="submit"
						className="rp-pill cu-prim"
						disabled={ocupado || sinPestanas || !cambio}
					>
						{ocupado ? "Guardando…" : "Guardar permisos"}
					</button>
				</div>
			</form>
		</Dialogo>
	);
}
