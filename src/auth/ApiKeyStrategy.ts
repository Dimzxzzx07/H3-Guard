import { AuthStrategy, AuthRequest, AuthResult } from "./AuthStrategy";
import { logger } from "../utils/LoggerFactory";

export class ApiKeyStrategy implements AuthStrategy {
  public name = "api-key";
  private secret: string;
  private headerName: string;
  private validKeys: Map<string, string>;

  constructor(secret: string, headerName: string = "X-API-Key") {
    this.secret = secret;
    this.headerName = headerName.toLowerCase();
    this.validKeys = new Map();
  }

  async authenticate(request: AuthRequest): Promise<AuthResult> {
    try {
      let apiKey: string | undefined;
      
      for (const [key, value] of Object.entries(request.headers)) {
        if (key.toLowerCase() === this.headerName) {
          apiKey = value;
          break;
        }
      }
      
      if (!apiKey) {
        return {
          success: false,
          error: "Missing API key header"
        };
      }
      
      const userId = this.validateApiKey(apiKey);
      
      if (!userId) {
        return {
          success: false,
          error: "Invalid API key"
        };
      }
      
      return {
        success: true,
        userId: userId,
        metadata: { apiKeyPrefix: apiKey.substring(0, 10) }
      };
    } catch (error: any) {
      logger.error(`API key auth failed: ${error.message}`);
      return {
        success: false,
        error: "Authentication failed"
      };
    }
  }

  private validateApiKey(apiKey: string): string | null {
    for (const [key, userId] of this.validKeys.entries()) {
      if (this.verifyKey(apiKey, key)) {
        return userId;
      }
    }
    return null;
  }

  private verifyKey(inputKey: string, storedKey: string): boolean {
    const crypto = require("crypto");
    const inputHash = crypto.createHmac("sha256", this.secret).update(inputKey).digest("hex");
    const storedHash = crypto.createHmac("sha256", this.secret).update(storedKey).digest("hex");
    return inputHash === storedHash;
  }

  public registerKey(apiKey: string, userId: string): void {
    this.validKeys.set(apiKey, userId);
    logger.info(`API key registered for user: ${userId}`);
  }

  public revokeKey(apiKey: string): boolean {
    const deleted = this.validKeys.delete(apiKey);
    if (deleted) {
      logger.info(`API key revoked`);
    }
    return deleted;
  }
}