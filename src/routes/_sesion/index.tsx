import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useFechas } from "#/components/reporteria/Cuenta";
import { Detalle } from "#/components/reporteria/Detalle";
import { Marco } from "#/components/reporteria/Marco";
import {
	columnasVisibles,
	lbl,
	sinFechasOcultas,
	sonPorDefecto,
} from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

export const Route = createFileRoute("/_sesion/")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// Mostrar u ocultar columnas no vuelve a pedir datos.
	loaderDeps: ({ search: { q, colf, fechaop, ord, pag } }) => ({
		q,
		colf,
		fechaop,
		ord,
		pag,
	}),
	loader: ({ deps }) => obtenerDetalle({ data: { ...deps, desde: "detalle" } }),
	head: () => ({
		meta: [{ title: "Solicitudes | Sistematización y Herramientas" }],
	}),
	component: PaginaDetalle,
});

function PaginaDetalle() {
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
			pestana="detalle"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = columnasVisibles(cols, fechas);
				return {
					modo: "detalle",
					nombre: "Solicitudes",
					rows: await obtenerFilasExcel({
						data: { ...filtros, desde: "detalle" },
					}),
					cols: visibles,
					heads: Object.fromEntries(visibles.map((k) => [k, lbl(k)])),
				};
			}}
		>
			<Detalle
				titulo="Solicitudes"
				datos={datos}
				filtros={filtros}
				cols={cols}
				actualizar={actualizar}
				setCols={(next) =>
					// Las de por defecto no se escriben en la URL.
					actualizar({ cols: sonPorDefecto(next, fechas) ? undefined : next })
				}
			/>
		</Marco>
	);
}
