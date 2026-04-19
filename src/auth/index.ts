import { AuthStrategy } from "./AuthStrategy";
import { JwtStrategy } from "./JwtStrategy";
import { ApiKeyStrategy } from "./ApiKeyStrategy";

export function createAuthStrategy(strategy: "jwt" | "api-key", secret: string, headerName: string): AuthStrategy {
  if (strategy === "jwt") {
    return new JwtStrategy(secret, headerName);
  } else if (strategy === "api-key") {
    return new ApiKeyStrategy(secret, headerName);
  }
  throw new Error(`Unknown auth strategy: ${strategy}`);
}

export { AuthStrategy, JwtStrategy, ApiKeyStrategy };