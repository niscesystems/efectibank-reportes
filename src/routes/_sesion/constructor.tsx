import {
	createFileRoute,
	redirect,
	stripSearchParams,
} from "@tanstack/react-router";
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
import { colfAlEntrar, sinFechasOcultas } from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

export const Route = createFileRoute("/_sesion/constructor")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// Al entrar, un reporte predeterminado se abre con las fechas de este mes. Solo
	// al entrar: si luego se cambian o se quitan en el panel, se respeta.
	beforeLoad: ({ cause, search }) => {
		if (cause !== "enter") return;
		const colf = colfAlEntrar(search.colf, search.rep);
		if (colf)
			throw redirect({
				to: "/constructor",
				search: { ...search, colf, fechaop: "o" },
				replace: true,
			});
	},
	// El reporte elegido y las columnas visibles no cambian las filas.
	loaderDeps: ({ search: { q, colf, fechaop, ord, pag } }) => ({
		q,
		colf,
		fechaop,
		ord,
		pag,
	}),
	loader: ({ deps }) =>
		obtenerDetalle({ data: { ...deps, desde: "constructor" } }),
	head: () => ({
		meta: [{ title: "Reportes | Sistematización y Herramientas" }],
	}),
	component: PaginaConstructor,
});

function PaginaConstructor() {
	const {
		cols: _cols,
		rcols: cols,
		vcols: _vcols,
		rep,
		...pedido
	} = Route.useSearch();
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
