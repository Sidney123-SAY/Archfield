// Appels à l'API Archfield (/api/v2). Sur le web, la session est un cookie httpOnly : rien n'est gardé dans la page.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function api(path, { method = "GET", body, form } = {}) {
  let r;
  try {
    r = await fetch("/api/v2" + path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: form || (body ? JSON.stringify(body) : undefined)
    });
  } catch {
    throw new ApiError(0, "Pas de connexion. Vérifiez internet puis réessayez.");
  }
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw new ApiError(r.status, data.error || "Une erreur est survenue. Réessayez dans un instant.");
  return data;
}
