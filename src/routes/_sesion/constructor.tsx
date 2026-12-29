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
import { usePuede, useUsuario } from "#/components/reporteria/Cuenta";
import { Marco } from "#/components/reporteria/Marco";
import { colfAlEntrar, colsDeExcel } from "#/lib/balas";
import { Permiso } from "#/lib/constants";
import { filtrosPermitidos } from "#/lib/cuenta";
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
	// Las columnas visibles no cambian las filas. El reporte sí puede: el servidor
	// comprueba que lo tenga permitido y, sin el panel de filtros, usa los suyos.
	loaderDeps: ({ search: { q, colf, fechaop, ord, pag, rep } }) => ({
		rep,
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
	const { cols: _cols, rcols, rep, ...pedido } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	const guardados = useGuardados();
	const usuario = useUsuario();
	const permitidas = usuario.columnas;
	const cols = usePuede()(Permiso.REPORTES_COLUMNAS) ? rcols : undefined;
	// Solo los filtros que tiene a la vista (el servidor ignora los otros).
	const filtros = filtrosPermitidos(pedido, "constructor", usuario, rep);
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
					permitidas,
				);
				const visibles = colsDeExcel(verCols);
				const heads = Object.fromEntries(visibles.map((k) => [k, titulo(k)]));
				// Este reporte muestra además las tareas pendientes de cada registro.
				const pendientes = reporte.tipo === "predef" && !!reporte.pendientes;
				const rows = await obtenerFilasExcel({
					data: { ...filtros, desde: "constructor", rep, pendientes },
				});
				if (!pendientes)
					return {
						modo: "detalle",
						nombre: reporte.t,
						rows,
						cols: visibles,
						heads,
					};
				const { hojaPendientes } = await import("#/lib/excel/hojas");
				const hoja = hojaPendientes(reporte.t, rows, visibles, heads);
				return {
					modo: "vista",
					nombre: reporte.t,
					hojas: [hoja],
					listo: `Excel listo: ${hoja.nota}.`,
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
