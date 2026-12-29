import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { BarraVista } from "#/components/reporteria/Cuenta";
import { obtenerSesion } from "#/server/sesion";

// Página en la que el navegador leyó la sesión por última vez.
let leidaEn: string | undefined;

// Todas las pestañas y las pantallas de cuenta exigen una sesión. El usuario
// queda en los datos de esta ruta (rol para mostrar u ocultar lo de admin, y
// las pestañas y fechas de su rol); cada función del servidor vuelve a
// comprobar la sesión por su cuenta.
export const Route = createFileRoute("/_sesion")({
	loader: async ({ location }) => {
		const usuario = await obtenerSesion();
		if (!usuario)
			throw redirect({ to: "/login", search: { volver: location.href } });
		if (typeof window !== "undefined") leidaEn = location.pathname;
		return { usuario };
	},
	// Se vuelve a leer al abrir otra página (así un cambio de permisos rige desde
	// la siguiente que abra), no en cada cambio de filtro. Sin esto el router no
	// la vuelve a pedir mientras se navega dentro de la app.
	shouldReload: ({ location }) => location.pathname !== leidaEn,
	component: () => (
		<>
			<Outlet />
			<BarraVista />
		</>
	),
});
