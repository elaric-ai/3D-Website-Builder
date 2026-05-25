-- Add thumbnail column to projects table (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'projects' AND column_name = 'thumbnail_url'
  ) THEN
    ALTER TABLE projects ADD COLUMN thumbnail_url TEXT;
  END IF;
END $$;

-- Add index for faster queries (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_projects_thumbnail'
  ) THEN
    CREATE INDEX idx_projects_thumbnail ON projects(thumbnail_url);
  END IF;
END $$;
