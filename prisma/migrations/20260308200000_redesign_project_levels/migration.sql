-- Migration: redesign_project_levels
-- Replace levelType enum with panelCount + columnCount per floor level.
-- Existing data: for each unique (projectId, name) group, count entries per old levelType.

-- 1. Add new columns to project_levels
ALTER TABLE "project_levels"
  ADD COLUMN IF NOT EXISTS "panel_count"  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "column_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "order"        INTEGER NOT NULL DEFAULT 0;

-- 2. Migrate existing data: for each (project_id, name) group, set panel_count / column_count
--    based on how many "panel" / "column" entries exist.
--    We'll use a CTE to compute the counts, then UPDATE one representative row per group.
WITH grouped AS (
  SELECT
    project_id,
    name,
    SUM(CASE WHEN level_type = 'panel'  THEN 1 ELSE 0 END) AS pc,
    SUM(CASE WHEN level_type = 'column' THEN 1 ELSE 0 END) AS cc,
    MIN(id) AS keep_id
  FROM "project_levels"
  GROUP BY project_id, name
)
UPDATE "project_levels" pl
SET panel_count  = g.pc,
    column_count = g.cc
FROM grouped g
WHERE pl.id = g.keep_id;

-- 3. Delete duplicate rows (non-representative rows for the same project_id + name)
DELETE FROM "project_levels"
WHERE id NOT IN (
  SELECT MIN(id)
  FROM "project_levels"
  GROUP BY project_id, name
);

-- 4. Drop the old level_type column and enum
ALTER TABLE "project_levels" DROP COLUMN IF EXISTS "level_type";

-- 5. Drop the old unique constraint and add the new one
DO $$
BEGIN
  -- Drop old unique constraint (name varies by Prisma version, try both)
  BEGIN
    ALTER TABLE "project_levels" DROP CONSTRAINT "project_levels_project_id_name_level_type_key";
  EXCEPTION WHEN undefined_object THEN NULL;
  END;
END$$;

ALTER TABLE "project_levels"
  ADD CONSTRAINT "project_levels_project_id_name_key" UNIQUE ("project_id", "name");

-- 6. Drop the LevelType enum if it exists
DROP TYPE IF EXISTS "LevelType";
