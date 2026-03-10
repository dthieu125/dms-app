-- CreateEnum
CREATE TYPE "TempStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "PkgStatus" AS ENUM ('submitted', 'rejected');

-- CreateTable
CREATE TABLE "temporary_submissions" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "package_name" TEXT NOT NULL,
    "requested_by_id" INTEGER NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "TempStatus" NOT NULL DEFAULT 'pending',
    "files_json" JSONB NOT NULL,
    "temp_folder_path" TEXT NOT NULL,
    "processed_by_id" INTEGER,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "temporary_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submit_packages" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "package_name" TEXT NOT NULL,
    "status" "PkgStatus" NOT NULL,
    "submitted_by_id" INTEGER NOT NULL,
    "requested_by_id" INTEGER,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "files_json" JSONB NOT NULL,
    "submission_ids" JSONB NOT NULL,
    "zip_rel_path" TEXT,

    CONSTRAINT "submit_packages_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "temporary_submissions" ADD CONSTRAINT "temporary_submissions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temporary_submissions" ADD CONSTRAINT "temporary_submissions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "temporary_submissions" ADD CONSTRAINT "temporary_submissions_processed_by_id_fkey" FOREIGN KEY ("processed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submit_packages" ADD CONSTRAINT "submit_packages_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submit_packages" ADD CONSTRAINT "submit_packages_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submit_packages" ADD CONSTRAINT "submit_packages_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
