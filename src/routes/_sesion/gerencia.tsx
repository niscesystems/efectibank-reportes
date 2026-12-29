// Vista Gerencia pasó a ser Solicitudes (a pedido del dueño, 2026-12-29). Los
// enlaces guardados siguen abriendo lo mismo, con sus filtros y columnas (vcols).

import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { busquedaSchema } from "#/components/reporteria/busqueda";
import { perSchema } from "#/lib/balas";

export const Route = createFileRoute("/_sesion/gerencia")({
	validateSearch: busquedaSchema.extend({
		per: perSchema,
		vcols: z.array(z.string()).optional().catch(undefined),
	}),
	beforeLoad: ({ search: { vcols, ...search } }) => {
		throw redirect({
			to: "/",
			search: { ...search, cols: vcols },
			replace: true,
		});
	},
});
