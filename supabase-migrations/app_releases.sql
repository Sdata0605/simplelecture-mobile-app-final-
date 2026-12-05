-- Migration: published app releases (drives the "Update available" bottom sheet in the mobile app)
-- Table: app_releases
-- Run this in the Supabase SQL editor. NOT run automatically.
--
-- To announce a new Android build AFTER it is live on Google Play, insert one row:
--   insert into app_releases (platform, version_code, version_name, title, message, is_mandatory)
--   values ('android', 22, '1.0.1', 'Update available', 'New lessons and bug fixes.', false);
-- version_code must match android.versionCode in the app.json of that build.
-- Set is_mandatory = true to stop students using older builds until they update.
-- To withdraw a release, set is_active = false on its row.

CREATE TABLE IF NOT EXISTS app_releases (
  id            bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform      text          NOT NULL CHECK (platform IN ('android', 'ios')),
  version_code  integer       NOT NULL CHECK (version_code > 0),
  version_name  text          NOT NULL,
  title         text          NOT NULL DEFAULT 'Update available',
  message       text          NOT NULL DEFAULT '',
  is_mandatory  boolean       NOT NULL DEFAULT false,
  store_url     text,
  is_active     boolean       NOT NULL DEFAULT true,
  published_at  timestamptz   NOT NULL DEFAULT now(),
  UNIQUE (platform, version_code)
);

ALTER TABLE app_releases ENABLE ROW LEVEL SECURITY;

-- Anyone (including logged-out visitors) may read active releases. Writes happen only from the SQL editor / service role.
DROP POLICY IF EXISTS "app_releases_read_active" ON app_releases;
CREATE POLICY "app_releases_read_active"
  ON app_releases
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);
