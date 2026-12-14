const API_BASE =
  import.meta.env.VITE_API_URL ??
  (typeof window !== 'undefined'
    ? `http://${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

let accessToken: string | null = sessionStorage.getItem('sj_access_token');
let onSessionExpiredCb: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) {
    sessionStorage.setItem('sj_access_token', token);
  } else {
    sessionStorage.removeItem('sj_access_token');
  }
}

export function getAccessToken() {
  return accessToken;
}

export function registerSessionExpiredHandler(cb: () => void) {
  onSessionExpiredCb = cb;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function rawFetch(path: string, init: RequestInit = {}, retryOn401 = true): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOn401 && !path.startsWith('/auth/')) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const data = await refreshRes.json();
      setAccessToken(data.accessToken);
      return rawFetch(path, init, false);
    } else {
      setAccessToken(null);
      if (onSessionExpiredCb) onSessionExpiredCb();
      throw new ApiError('Sesión expirada por inactividad. Inicie sesión nuevamente.', 401, 'SESSION_EXPIRED');
    }
  }

  return res;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await rawFetch(path, init);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.mensaje ?? data.error ?? 'Error al comunicarse con el servidor',
      res.status,
      data.error,
      data.detalles
    );
  }
  return data as T;
}

export async function downloadRemito(hojaRutaId: number, simularFallaPdf = false) {
  const query = simularFallaPdf ? '?simularFallaPdf=true' : '';
  const res = await rawFetch(`/hojas-ruta/${hojaRutaId}/remito${query}`, { method: 'GET' });
  if (!res.ok) {
    throw new ApiError('No se pudo generar el documento de despacho', res.status);
  }
  const fallbackFormat = res.headers.get('X-Fallback-Format');
  const blob = await res.blob();
  const ext = fallbackFormat === 'CSV' ? 'csv' : 'pdf';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `remito-hoja-${hojaRutaId}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { format: fallbackFormat === 'CSV' ? 'CSV' : 'PDF' };
}

export async function downloadArucoTemplate(arucoCm = 5) {
  const res = await rawFetch(`/bultos/aruco-template?arucoCm=${arucoCm}`, { method: 'GET' });
  if (!res.ok) {
    throw new ApiError('No se pudo descargar la plantilla ArUco', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `plantilla-aruco-${arucoCm}cm.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
