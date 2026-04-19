export interface ServerConfig {
  port: number;
  host: string;
  certs: {
    key: string;
    cert: string;
  };
}

export interface AuthConfig {
  strategy: "jwt" | "api-key";
  secret: string;
  header_name: string;
}

export interface RateLimitConfig {
  max_requests: number;
  window_ms: number;
}

export interface BackendConfig {
  target: string;
  timeout: number;
}

export interface FullConfig {
  server: ServerConfig;
  auth: AuthConfig;
  rate_limit: RateLimitConfig;
  backend: BackendConfig;
}