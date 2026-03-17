-- Add pour_zone column to project_levels table
ALTER TABLE "project_levels" ADD COLUMN "pour_zone" TEXT;

-- Create general_documents table
CREATE TABLE "general_documents" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "file_path" TEXT NOT NULL,
    "original_filename" TEXT NOT NULL,
    "uploaded_by" INTEGER NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "general_documents_pkey" PRIMARY KEY ("id")
);

-- Add foreign key from general_documents to users
ALTER TABLE "general_documents" ADD CONSTRAINT "general_documents_uploaded_by_fkey"
    FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
