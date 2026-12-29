import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import type { z } from "zod";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useUsuario } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { PanelTareas, Tareas } from "#/components/reporteria/Tareas";
import {
	filtroTextoTareas,
	fmt,
	sinColsOcultas,
	tareasPorDefecto,
	tareasSchema,
} from "#/lib/balas";
import { filtrosTareasPermitidos } from "#/lib/cuenta";
import { obtenerTareas } from "#/server/balas";

// Los filtros de solicitudes siguen en la URL (se conservan al volver a las
// otras pestañas), pero aquí solo se aplican los de tareas (t*).
const schema = busquedaSchema.extend(tareasSchema.shape);
type BusquedaTareas = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/tareas")({
	validateSearch: schema,
	search: {
		middlewares: [stripSearchParams({ ...porDefecto, ...tareasPorDefecto })],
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
	const { q, colf, fechaop, ord, tv, tq, tf, tfa, tfb, tsin, tord } =
		Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaTareas>();
	const usuario = useUsuario();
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
				const hoja = hojaTareas(datos.grupos);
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
			<Tareas datos={datos} f={f} actualizar={actualizar} />
		</Marco>
	);
}
