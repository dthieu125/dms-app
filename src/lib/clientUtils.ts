/**
 * Client-safe utilities (no Node.js modules — safe to import in client components).
 */

/**
 * Build the URL to serve a file via the /api/files/ route.
 *
 * DB-stored filePath is relative to the storage root:
 *   "projects/{id}/Internal/Shop Drawing/Panel/L1/file.pdf"
 *
 * The API route /api/files/[projectId]/[...path] prepends "projects/{id}" internally,
 * so the URL must only contain the path AFTER that prefix:
 *   /api/files/{id}/Internal/Shop Drawing/Panel/L1/file.pdf
 */
export function fileUrl(projectId: number, filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/^projects\/\d+\//, "");
  return `/api/files/${projectId}/${normalized}`;
}
