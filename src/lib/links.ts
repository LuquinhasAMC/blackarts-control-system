/** Endereços públicos do app BlackArts (site publicado). */
export const APP_URL = "https://blackarts.vercel.app"

/** Página de uma obra no app. */
export function appItemUrl(identifier: string): string {
  return `${APP_URL}/item/${encodeURIComponent(identifier)}`
}
