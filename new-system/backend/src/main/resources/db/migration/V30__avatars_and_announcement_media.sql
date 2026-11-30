CREATE TABLE media_assets (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('avatar', 'announcement')),
    owner_id TEXT,
    content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
    bytes_size INTEGER NOT NULL CHECK (bytes_size > 0),
    sha256 TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX idx_media_assets_kind_created ON media_assets(kind, created_at);

ALTER TABLE users ADD COLUMN avatar_asset_id TEXT;
ALTER TABLE users ADD COLUMN avatar_updated_at TEXT;
ALTER TABLE site_announcements ADD COLUMN image_asset_ids TEXT NOT NULL DEFAULT '[]';

CREATE TABLE announcement_reads (
    user_id TEXT NOT NULL,
    announcement_id TEXT NOT NULL,
    seen_updated_at TEXT NOT NULL,
    read_at TEXT NOT NULL,
    PRIMARY KEY (user_id, announcement_id)
);
CREATE INDEX idx_announcement_reads_announcement ON announcement_reads(announcement_id);
