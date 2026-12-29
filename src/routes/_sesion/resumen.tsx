import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useUsuario } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { Resumen } from "#/components/reporteria/Resumen";
import { filtroTexto, fmt } from "#/lib/balas";
import { filtrosPermitidos } from "#/lib/cuenta";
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
	// Solo los filtros que tiene a la vista (el servidor ignora los otros).
	const filtros = filtrosPermitidos(pedido, "resumen", useUsuario());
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
