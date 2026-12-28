// Copia de Solicitudes (index.tsx) a pedido del dueño, 2026-12-28: mismos datos,
// filtros y tabla, con sus propias columnas visibles (vcols) para que cambiarlas
// aquí no toque Solicitudes, y su propio permiso en Usuarios. A diferencia de
// Solicitudes, el panel de filtros empieza siempre oculto y el buscador va arriba
// del título, y debajo de él el periodo y el filtro por estado (Periodo, Recorrido).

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
	columnasVisibles,
	lbl,
	perSchema,
	sinFechasOcultas,
	sonPorDefecto,
} from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

// El periodo (per) es solo de esta pestaña.
const schema = busquedaSchema.extend({ per: perSchema });
type BusquedaGerencia = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/gerencia")({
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
	loader: ({ deps }) =>
		obtenerDetalle({ data: { ...deps, desde: "gerencia" } }),
	head: () => ({
		meta: [{ title: "Vista Gerencia | Sistematización y Herramientas" }],
	}),
	component: PaginaGerencia,
});

function PaginaGerencia() {
	const {
		cols: _cols,
		rcols: _rcols,
		vcols: cols,
		rep: _rep,
		...pedido
	} = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaGerencia>();
	// Las fechas que no permite su rol tampoco van como columnas del Excel.
	const fechas = useFechas();
	// Sin filtros ni orden sobre fechas que su rol no ve (el servidor los ignora).
	const filtros = sinFechasOcultas(pedido, fechas);
	return (
		<Marco
			pestana="gerencia"
			panelOculto
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = columnasVisibles(cols, fechas);
				return {
					modo: "detalle",
					nombre: "Vista Gerencia",
					rows: await obtenerFilasExcel({
						data: { ...filtros, desde: "gerencia" },
					}),
					cols: visibles,
					heads: Object.fromEntries(visibles.map((k) => [k, lbl(k)])),
				};
			}}
		>
			<Detalle
				titulo="Vista Gerencia"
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
					actualizar({ vcols: sonPorDefecto(next, fechas) ? undefined : next })
				}
			/>
		</Marco>
	);
}
