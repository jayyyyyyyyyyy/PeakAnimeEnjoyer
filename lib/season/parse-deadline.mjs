// Le scadenze arrivano da Postgres come timestamptz ISO completi
// (es. "2027-01-20T10:00:00+00:00"): non vanno concatenati con un orario.
export function parseDeadline(deadline) {
  if (typeof deadline !== "string" || deadline.trim() === "") return null

  const date = new Date(deadline)

  return Number.isNaN(date.getTime()) ? null : date
}
