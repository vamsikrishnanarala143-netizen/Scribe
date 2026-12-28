const BASE = import.meta.env.VITE_API_URL;
export async function api(path, { method = "GET", body, blob } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Authorization: `Bearer ${sessionStorage.token || ""}`,
      ...(body && !isForm && { "Content-Type": "application/json" }),
    },
    body: isForm ? body : body && JSON.stringify(body),
  });
  if (res.status === 401 && path !== "/login") { sessionStorage.clear(); location.reload(); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "Request failed");
  return blob ? res.blob() : res.json();
}
export async function downloadPdf(id) {
  const url = URL.createObjectURL(await api(`/visits/${id}/pdf`, { blob: true }));
  Object.assign(document.createElement("a"), { href: url, download: `visit-${id}.pdf` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
