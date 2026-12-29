import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useFechas } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { Resumen } from "#/components/reporteria/Resumen";
import { filtroTexto, fmt, sinFechasOcultas } from "#/lib/balas";
import { obtenerResumen } from "#/server/balas";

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
		cols: _cols,
		rcols: _rcols,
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
				const { hojasResumen } = await import("#/lib/excel/hojas");
				return {
					modo: "vista",
					nombre: "Resumen",
					hojas: hojasResumen(datos),
					listo: `Excel listo: resumen de ${fmt(datos.filtradas)} registros.`,
					// El orden de las tablas no cambia el resumen.
					filtros: filtroTexto({ ...filtros, ord: "" }),
				};
			}}
		>
			<Resumen datos={datos} />
		</Marco>
	);
}
