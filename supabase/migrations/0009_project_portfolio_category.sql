-- Classify public projects by who they are for / who owns them.
-- Keep this separate from `kind`, which describes the project format
-- (for example Tool, Experiment, or Platform).

ALTER TABLE projects
  ADD COLUMN portfolio_category text;

UPDATE projects
SET portfolio_category = CASE lower(btrim(kind))
  WHEN 'client' THEN 'client'
  WHEN 'in-house' THEN 'in_house'
  WHEN 'in_house' THEN 'in_house'
  WHEN 'in house' THEN 'in_house'
  WHEN 'inhouse' THEN 'in_house'
  ELSE 'other'
END;

ALTER TABLE projects
  ALTER COLUMN portfolio_category SET DEFAULT 'other',
  ALTER COLUMN portfolio_category SET NOT NULL,
  ADD CONSTRAINT projects_portfolio_category_check
    CHECK (portfolio_category IN ('client', 'in_house', 'other'));

CREATE INDEX idx_projects_public_portfolio_category
  ON projects (portfolio_category, created_at DESC)
  WHERE public = true;

COMMENT ON COLUMN projects.portfolio_category IS
  'Public portfolio section: client, in_house, or other. Separate from project kind.';
