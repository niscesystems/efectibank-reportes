import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import {
	Constructor,
	useGuardados,
	verReporte,
} from "#/components/reporteria/Constructor";
import { useFechas } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { sinFechasOcultas } from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

export const Route = createFileRoute("/_sesion/constructor")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// El reporte elegido y las columnas visibles no cambian las filas.
	loaderDeps: ({ search: { q, colf, fechaop, ord } }) => ({
		q,
		colf,
		fechaop,
		ord,
	}),
	loader: ({ deps }) =>
		obtenerDetalle({ data: { ...deps, desde: "constructor" } }),
	head: () => ({
		meta: [{ title: "Constructor de Reportes | Solicitudes – Balas de plata" }],
	}),
	component: PaginaConstructor,
});

function PaginaConstructor() {
	const { cols, rep, ...pedido } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	const guardados = useGuardados();
	const fechas = useFechas();
	// Sin filtros ni orden sobre fechas que su rol no ve (el servidor los ignora).
	const filtros = sinFechasOcultas(pedido, fechas);
	return (
		<Marco
			pestana="constructor"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const { reporte, verCols, titulo } = verReporte(
					rep,
					guardados.lista,
					cols,
					fechas,
				);
				return {
					modo: "detalle",
					nombre: reporte.t,
					rows: await obtenerFilasExcel({
						data: { ...filtros, desde: "constructor" },
					}),
					cols: verCols,
					heads: Object.fromEntries(verCols.map((k) => [k, titulo(k)])),
				};
			}}
		>
			<Constructor
				datos={datos}
				filtros={filtros}
				cols={cols}
				rep={rep}
				actualizar={actualizar}
				guardados={guardados}
			/>
		</Marco>
	);
}
