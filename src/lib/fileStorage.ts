import path from "path";
import fs from "fs";

// ─────────────────────────────────────────────────────────────────
// Option type → folder name mapping (Internal drawings)
// ─────────────────────────────────────────────────────────────────
const OPTION_FOLDER: Record<string, string> = {
  elevation: "Elevation",
  marking_plan: "Marking Plan",
  panel: "Panel",
  column: "Column",
  connection_detail: "Connection Detail",
  beam: "Beam",
};

// External: category → display folder
const EXT_CATEGORY_FOLDER: Record<string, string> = {
  architecture: "Architecture",
  structure: "Structure",
  precast: "Precast",
};

// External: subType → display folder
const EXT_SUBTYPE_FOLDER: Record<string, string> = {
  // Architecture subtypes
  footing: "Footing",
  section: "Section",
  concrete_setout: "Concrete Setout",
  precast_elevation: "Precast Elevation",
  wall_setout: "Wall Setout",
  // Structure subtypes
  marking_plan: "Marking Plan",
  connection_detail: "Connection Detail",
  // Precast subtypes
  requirement: "Requirement",
  markup: "Markup",
};

// ─────────────────────────────────────────────────────────────────
// Resolve External document storage directory
//
// Structure:
//   /storage/projects/{projectId}/External/
//     Architecture/Footing/
//     Architecture/Section/
//     Structure/Marking Plan/
//     ...
// ─────────────────────────────────────────────────────────────────
export function resolveExternalStorageDir(
  projectId: number,
  category: string,
  subType: string
): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const safeCat = EXT_CATEGORY_FOLDER[category] ?? category;
  const safeSub = EXT_SUBTYPE_FOLDER[subType] ?? subType;
  return path.resolve(
    process.cwd(),
    storageRoot,
    "projects",
    String(projectId),
    "External",
    safeCat,
    safeSub
  );
}

export function resolveExternalFilePaths(
  projectId: number,
  category: string,
  subType: string,
  name: string,
  revision: string | null | undefined,
  ext: string = ".pdf"
): { absolutePath: string; relativePath: string } {
  const dir = resolveExternalStorageDir(projectId, category, subType);
  const safeName = name.replace(/[/\\..]/g, "_");
  const revSuffix = revision ? `_Rev${revision.replace(/[/\\..]/g, "_")}` : "";
  const filename = `${safeName}${revSuffix}${ext}`;
  const absolutePath = path.join(dir, filename);

  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const relativePath = path.relative(path.resolve(process.cwd(), storageRoot), absolutePath);
  return { absolutePath, relativePath };
}

// ─────────────────────────────────────────────────────────────────
// Marking Plan subfolder routing based on drawing name keywords
// ─────────────────────────────────────────────────────────────────
function getMPSubfolder(drawingName: string): string | null {
  const lower = drawingName.toLowerCase();
  if (lower.includes("dowel"))   return "Dowel Plan";
  if (lower.includes("bracing")) return "Bracing Plan";
  if (lower.includes("halfen"))  return "Halfen";
  return null; // plain marking plan → stays in the level folder
}

// ─────────────────────────────────────────────────────────────────
// Resolve the absolute directory to store a submitted file
//
// Structure:
//   /storage/projects/{projectId}/Internal/Shop Drawing/
//     Elevation/                          ← no level subfolder
//     Marking Plan/{level}/               ← plain marking plans
//     Marking Plan/{level}/Dowel Plan/    ← keyword: dowel
//     Marking Plan/{level}/Bracing Plan/  ← keyword: bracing
//     Marking Plan/{level}/Halfen/        ← keyword: halfen
//     Panel/{level}/{zone?}/
//     Column/{level}/{zone?}/
//     Connection Detail/
// ─────────────────────────────────────────────────────────────────
export function resolveStorageDir(
  projectId: number,
  optionType: string,
  level: string | null | undefined,
  zone?: string | null,
  drawingName?: string | null
): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const base = path.resolve(
    process.cwd(),
    storageRoot,
    "projects",
    String(projectId),
    "Internal",
    "Shop Drawing",
    OPTION_FOLDER[optionType] ?? optionType
  );

  // Elevation has no level sub-folder
  if (optionType === "elevation" || !level) {
    return base;
  }

  // Sanitise level to prevent path traversal
  const safeLevel = level.replace(/[/\\..]/g, "_").trim();
  const levelDir = path.join(base, safeLevel);

  // Marking Plan: route into named subfolders based on drawing name keywords
  if (optionType === "marking_plan" && drawingName) {
    const sub = getMPSubfolder(drawingName);
    if (sub) return path.join(levelDir, sub);
    return levelDir; // plain marking plan → no extra subfolder
  }

  // Optional zone sub-folder (panel, column, beam)
  if (zone && zone.trim()) {
    const safeZone = zone.replace(/[/\\..]/g, "_").trim();
    return path.join(levelDir, safeZone);
  }

  return levelDir;
}

// ─────────────────────────────────────────────────────────────────
// Build the final filename and return both absolute path & relative path
// ─────────────────────────────────────────────────────────────────
export function resolveFilePaths(
  projectId: number,
  drawingName: string,
  optionType: string,
  revision: string,
  status: string,
  level: string | null | undefined,
  ext: string = ".pdf",
  zone?: string | null
): { absolutePath: string; relativePath: string } {
  const dir = resolveStorageDir(projectId, optionType, level, zone, drawingName);

  // Sanitise inputs to prevent path traversal
  const safeName = drawingName.replace(/[/\\..]/g, "_");
  const safeRev = revision.replace(/[/\\..]/g, "_");
  const safeStatus = status.replace(/[/\\..]/g, "_");

  const filename = `${safeName}_Rev${safeRev}_${safeStatus}${ext}`;
  const absolutePath = path.join(dir, filename);

  // Relative path stored in DB (relative to storage root)
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const relativePath = path.relative(path.resolve(process.cwd(), storageRoot), absolutePath);

  return { absolutePath, relativePath };
}

// ─────────────────────────────────────────────────────────────────
// Ensure directory exists, creating it recursively if needed
// ─────────────────────────────────────────────────────────────────
export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

// ─────────────────────────────────────────────────────────────────
// Resolve absolute path from a stored relative path
// ─────────────────────────────────────────────────────────────────
export function absoluteFromRelative(relativePath: string): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  return path.resolve(process.cwd(), storageRoot, relativePath);
}

// ─────────────────────────────────────────────────────────────────
// Get the Internal/ root for a project (used by Download All)
// ─────────────────────────────────────────────────────────────────
export function getProjectInternalDir(projectId: number): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  return path.resolve(
    process.cwd(),
    storageRoot,
    "projects",
    String(projectId),
    "Internal"
  );
}

// ─────────────────────────────────────────────────────────────────
// Temporary submit staging folder
// storage/projects/{id}/temp/{folderName}/
// ─────────────────────────────────────────────────────────────────
export function resolveTempDir(projectId: number, folderName: string): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  return path.resolve(
    process.cwd(),
    storageRoot,
    "projects",
    String(projectId),
    "temp",
    folderName
  );
}

// ─────────────────────────────────────────────────────────────────
// Packages (zip archives for submit/reject history)
// storage/projects/{id}/packages/
// ─────────────────────────────────────────────────────────────────
export function resolvePackagesDir(projectId: number): string {
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  return path.resolve(
    process.cwd(),
    storageRoot,
    "projects",
    String(projectId),
    "packages"
  );
}
