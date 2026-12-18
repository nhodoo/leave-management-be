import type { Env } from './env';
export function databaseUrl(
  env: Pick<Env, 'DB_USER' | 'DB_PASSWORD' | 'DB_HOST' | 'DB_PORT' | 'DB_NAME'>,
  schema = 'public',
) {
  const url = new URL('postgresql://localhost');
  url.hostname = env.DB_HOST;
  url.port = String(env.DB_PORT);
  url.username = env.DB_USER;
  url.password = env.DB_PASSWORD;
  url.pathname = '/' + encodeURIComponent(env.DB_NAME);
  url.searchParams.set('schema', schema);
  return url.toString();
}
