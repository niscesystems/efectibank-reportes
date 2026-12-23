/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
	app(input) {
		return {
			name: "efe-dashboard",
			removal: input?.stage === "production" ? "retain" : "remove",
			protect: false,
			home: "cloudflare",
		};
	},
	async run() {
		// Cadena de conexión de Neon (la "directa", sin -pooler: Hyperdrive ya
		// hace el pool). Se define por stage con `npx sst secret set`.
		const databaseUrl = new sst.Secret("DatabaseUrl");

		const database = new sst.cloudflare.Hyperdrive("Database", {
			caching: false,
			connectionLimit: 5,
			origin: databaseUrl.value.apply((valor) => {
				const url = new URL(valor);
				if (url.protocol !== "postgres:" && url.protocol !== "postgresql:")
					throw new Error("DatabaseUrl debe ser una URL de PostgreSQL.");
				return {
					database: decodeURIComponent(url.pathname.slice(1)),
					host: url.hostname,
					password: decodeURIComponent(url.password),
					port: url.port ? Number(url.port) : 5432,
					scheme: "postgres" as const,
					user: decodeURIComponent(url.username),
				};
			}),
		});

		new sst.cloudflare.TanStackStart("Dashboard", {
			path: ".",
			link: [database],
			// Dominio propio (zona niscesystems.com en la misma cuenta de
			// Cloudflare). Los otros stages llevan su nombre delante con guion
			// (dev-efectibank-dash…): un solo nivel bajo la zona, que cubre el
			// certificado gratuito de Cloudflare (dev.efectibank-dash… no).
			domain: {
				name:
					$app.stage === "production"
						? "efectibank-dash.niscesystems.com"
						: `${$app.stage}-efectibank-dash.niscesystems.com`,
			},
			transform: {
				server: {
					compatibility: { date: "2026-08-04", flags: ["nodejs_compat"] },
				},
			},
		});
	},
});
