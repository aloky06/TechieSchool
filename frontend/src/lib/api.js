const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function api(path, options = {}) {
  if (!API_URL) {
    throw new ApiError("API address is not configured. Set NEXT_PUBLIC_API_URL and restart the app.");
  }
  const headers = { Accept: "application/json", ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem("techie_token");
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      body: options.body && typeof options.body !== "string" ? JSON.stringify(options.body) : options.body,
    });
  } catch {
    throw new ApiError(`Can't reach the Techie School service at ${API_URL}. Check that the backend is running.`);
  }
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const message = (data && typeof data === "object" && (data.message || data.error)) ||
      (response.status === 401 ? "Please sign in again to continue." : `Request failed (${response.status}). Please try again.`);
    throw new ApiError(message, response.status);
  }
  return data;
}

export function friendlyError(error) {
  return error instanceof Error && error.message ? error.message : "Something went wrong. Please try again.";
}
