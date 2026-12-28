import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useFechas } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { Resumen } from "#/components/reporteria/Resumen";
import { columnasVisibles, lbl, sinFechasOcultas } from "#/lib/balas";
import { obtenerFilasExcel, obtenerResumen } from "#/server/balas";

export const Route = createFileRoute("/_sesion/resumen")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// El orden y las columnas visibles no cambian el resumen.
	loaderDeps: ({ search: { q, colf, fechaop } }) => ({ q, colf, fechaop }),
	loader: ({ deps }) => obtenerResumen({ data: { ...deps, ord: "" } }),
	head: () => ({
		meta: [{ title: "Resumen | Sistematización y Herramientas" }],
	}),
	component: PaginaResumen,
});

function PaginaResumen() {
	const {
		cols,
		rcols: _rcols,
		vcols: _vcols,
		rep: _rep,
		...pedido
	} = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	// Las fechas que no permite su rol tampoco van como columnas del Excel.
	const fechas = useFechas();
	// Sin filtros ni orden sobre fechas que su rol no ve (el servidor los ignora).
	const filtros = sinFechasOcultas(pedido, fechas);
	return (
		<Marco
			pestana="resumen"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = columnasVisibles(cols, fechas);
				return {
					modo: "resumen",
					nombre: "Resumen",
					rows: await obtenerFilasExcel({
						data: { ...filtros, desde: "resumen" },
					}),
					cols: visibles,
					heads: Object.fromEntries(visibles.map((k) => [k, lbl(k)])),
				};
			}}
		>
			<Resumen datos={datos} />
		</Marco>
	);
}
