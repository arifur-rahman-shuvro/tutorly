import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental cache: every page here is per-user and rendered on demand, so nothing is cached publicly.
export default defineCloudflareConfig();
