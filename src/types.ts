export interface Env {
  DB: D1Database;
  CONTENT: R2Bucket;
  BASE_DOMAIN: string;
  DASHBOARD_HOST: string;
  OWNER_EMAIL: string;
  TEAM_DOMAIN: string;
  ACCESS_AUD_DASHBOARD: string;
  ACCESS_AUD_PAGES: string;
  LOCAL_AUTH_BYPASS: string;
}

export interface PageRow {
  id: string;
  short_code: string;
  name: string;
  pinned: number;
  deleting: number;
  current_revision: number;
  created_at: string;
  updated_at: string;
  revision_count?: number;
}

export interface RevisionRow {
  id: string;
  page_id: string;
  revision: number;
  manifest_json: string;
  file_count: number;
  total_bytes: number;
  restored_from: number | null;
  storage_key: string | null;
  created_at: string;
}

export interface ManifestEntry {
  path: string;
  contentType: string;
  size: number;
}

export interface PageResult {
  name: string;
  id: string;
  revision: number;
  url: string;
  pinned?: boolean;
  createdAt?: string;
  updatedAt?: string;
  revisionCount?: number;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "request_failed",
  ) {
    super(message);
  }
}
