import {
	createFileRoute,
	redirect,
	stripSearchParams,
} from "@tanstack/react-router";
import { z } from "zod";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { usePuede, useUsuario } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { PanelTareas, Tareas } from "#/components/reporteria/Tareas";
import {
	colsDeTarea,
	filtroTextoTareas,
	fmt,
	sinColsOcultas,
	tareasPorDefecto,
	tareasSchema,
} from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import { filtrosTareasPermitidos } from "#/lib/cuenta";
import { obtenerTareas } from "#/server/balas";

// Los filtros de solicitudes siguen en la URL (se conservan al volver a las
// otras pestañas), pero aquí solo se aplican los de tareas (t*).
const schema = busquedaSchema.extend({
	...tareasSchema.shape,
	// Columnas visibles de las tareas; no cambian las filas.
	tcols: z.array(z.string()).optional().catch(undefined),
});
type BusquedaTareas = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/tareas")({
	validateSearch: schema,
	search: {
		middlewares: [stripSearchParams({ ...porDefecto, ...tareasPorDefecto })],
	},
	// Al entrar siempre está marcada solo Pendientes y se ven las columnas del
	// inicio, sin los ID (a pedido del dueño, 2026-12-30), aunque la URL traiga otra
	// cosa. Solo al entrar: lo que se marque después se respeta.
	beforeLoad: ({ cause, search }) => {
		if (cause !== "enter") return;
		if (search.tv === tareasPorDefecto.tv && !search.tcols) return;
		throw redirect({
			to: "/tareas",
			search: { ...search, tv: tareasPorDefecto.tv, tcols: undefined },
			replace: true,
		});
	},
	loaderDeps: ({ search: { tv, tq, tf, tfa, tfb, tsin, tord } }) => ({
		tv,
		tq,
		tf,
		tfa,
		tfb,
		tsin,
		tord,
	}),
	loader: ({ deps }) => obtenerTareas({ data: deps }),
	head: () => ({
		meta: [{ title: "Tareas | Sistematización y Herramientas" }],
	}),
	component: PaginaTareas,
});

function PaginaTareas() {
	const { q, colf, fechaop, ord, tv, tq, tf, tfa, tfb, tsin, tord, tcols } =
		Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaTareas>();
	const usuario = useUsuario();
	const cols = colsDeTarea(
		usePuede()(Permiso.TAREAS_COLUMNAS) ? tcols : undefined,
	);
	// Solo los filtros que tiene a la vista (el servidor ignora los otros).
	const f = filtrosTareasPermitidos(
		{ tv, tq, tf, tfa, tfb, tsin, tord },
		usuario,
	);
	return (
		<Marco
			pestana="tareas"
			datos={datos}
			filtros={sinColsOcultas({ q, colf, fechaop, ord }, usuario.columnas)}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const { hojaTareas } = await import("#/lib/excel/hojas");
				const hoja = hojaTareas(datos.grupos, cols);
				return {
					modo: "vista",
					nombre: "Tareas",
					hojas: [hoja],
					listo: `Excel listo: ${fmt(hoja.filas.length)} tareas.`,
					filtros: filtroTextoTareas(f),
				};
			}}
			lateral={{
				etiqueta: "Filtros de tareas",
				contenido: <PanelTareas datos={datos} f={f} actualizar={actualizar} />,
			}}
		>
			<Tareas
				datos={datos}
				f={f}
				cols={cols}
				actualizar={actualizar}
				setCols={(tcols) => actualizar({ tcols })}
			/>
		</Marco>
	);
}
