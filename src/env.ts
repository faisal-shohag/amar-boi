import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (v: string | undefined) => v || undefined;

export const variables = defineEnvVars({
	TURSO_DB_URL: { description: 'libsql:// URL of the Turso database' },
	TURSO_TOKEN: { description: 'Turso auth token (optional for local file: databases)', schema: optional },
	GOOGLE_CLIENT_ID: { description: 'Google OAuth client id (Web application) — enables Drive features', schema: optional },
	GOOGLE_CLIENT_SECRET: { description: 'Google OAuth client secret', schema: optional },
	TOKEN_SECRET: {
		description: 'Base64 32-byte key: encrypts the stored Google refresh token and signs the login cookie',
		schema: (v) => {
			if (!v) return undefined;
			if (Buffer.from(v, 'base64').length !== 32) throw new Error('TOKEN_SECRET must be 32 bytes, base64 encoded');
			return v;
		}
	},
	APP_PASSWORD: { description: 'Password gate for the whole app; unset = no gate (local dev only)', schema: optional }
});
