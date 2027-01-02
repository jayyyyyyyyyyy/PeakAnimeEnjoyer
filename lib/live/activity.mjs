/**
 * What the page knows of its clubs: "id:version" of each `club_activity` row.
 * Two equal signatures mean that nothing has changed.
 */
export function getActivitySignature(rows) {
  return (rows ?? [])
    .map(({ club_id, version }) => `${club_id}:${version}`)
    .sort()
    .join()
}
