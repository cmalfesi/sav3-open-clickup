declare namespace Cloudflare {
  interface Env {
    CLICKUP_BOOTSTRAP_OWNER_ID?: string;
    CLICKUP_BOOTSTRAP_OWNER_EMAIL?: string;
    CLICKUP_BOOTSTRAP_OWNER_PRIVATE?: string;
    SAV3_JOB_SECRET?: string;
    RESEND_API_KEY?: string;
    MAIL_FROM?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    GOOGLE_WORKSPACE_DOMAIN?: string;
    ASSETS?: Fetcher;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
