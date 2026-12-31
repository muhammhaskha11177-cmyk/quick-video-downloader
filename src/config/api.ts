// Reads the optional deployed backend URL from Vite environment variables (no hardcoded localhost).
// Leave VITE_API_URL empty when frontend and backend are served from the same origin.
const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';

export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
