/**
 * For generateStaticParams in a [param] folder. The static build for shared hosting
 * (STATIC_EXPORT=1, deploy/make-build.ps1) builds the page once with "_" as the value; the server's
 * .htaccess serves that copy for every real value and useRouteParams() reads it from the address.
 * The normal Node server builds nothing ahead and renders each address when asked.
 */
export function routeStaticParams(...names: string[]): Record<string, string>[] {
  return process.env.STATIC_EXPORT ? [Object.fromEntries(names.map((n) => [n, "_"]))] : [];
}
