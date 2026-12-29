// Solicitudes. Es la que se llamaba Vista Gerencia: el 2026-12-29 el dueño quitó
// la anterior y le dio su nombre. El panel de filtros empieza siempre oculto; el
// buscador va arriba y debajo el periodo y el filtro por estado.

import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import type { z } from "zod";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { useFechas } from "#/components/reporteria/Cuenta";
import { Detalle } from "#/components/reporteria/Detalle";
import { Marco } from "#/components/reporteria/Marco";
import { Buscador } from "#/components/reporteria/PanelFiltros";
import { Periodo } from "#/components/reporteria/Periodo";
import { Recorrido } from "#/components/reporteria/Recorrido";
import {
	colsDeExcel,
	columnasVisibles,
	lbl,
	perSchema,
	sinFechasOcultas,
	sonPorDefecto,
} from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

// El periodo (per) es solo de esta pestaña.
const schema = busquedaSchema.extend({ per: perSchema });
type BusquedaDetalle = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/")({
	validateSearch: schema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// Mostrar u ocultar columnas no vuelve a pedir datos.
	loaderDeps: ({ search: { q, colf, fechaop, ord, pag, per } }) => ({
		q,
		colf,
		fechaop,
		ord,
		pag,
		per,
	}),
	loader: ({ deps }) => obtenerDetalle({ data: { ...deps, desde: "detalle" } }),
	head: () => ({
		meta: [{ title: "Solicitudes | Sistematización y Herramientas" }],
	}),
	component: PaginaDetalle,
});

function PaginaDetalle() {
	const { cols, rcols: _rcols, rep: _rep, ...pedido } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaDetalle>();
	// Las fechas que no permite su rol tampoco van como columnas del Excel.
	const fechas = useFechas();
	// Sin filtros ni orden sobre fechas que su rol no ve (el servidor los ignora).
	const filtros = sinFechasOcultas(pedido, fechas);
	return (
		<Marco
			pestana="detalle"
			panelOculto
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = colsDeExcel(columnasVisibles(cols, fechas));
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
				buscador={
					<Buscador filtros={filtros} actualizar={actualizar} sinLimpiar />
				}
				estados={
					<>
						<Periodo
							filtros={filtros}
							sinFecha={datos.sinFechaPeriodo}
							actualizar={actualizar}
						/>
						<Recorrido
							segmentos={datos.segmentos}
							filtros={filtros}
							actualizar={actualizar}
						/>
					</>
				}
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
