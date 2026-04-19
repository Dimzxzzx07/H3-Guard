import * as jwt from "jsonwebtoken";
import { createHmac } from "crypto";
import { logger } from "./LoggerFactory";

export class TokenGenerator {
  static generateJWT(userId: string, secret: string, expiresIn: string = "30d"): string {
    const payload = { 
      sub: userId,
      iat: Math.floor(Date.now() / 1000),
      iss: "h3-guard"
    };
    const token = jwt.sign(payload, secret, { expiresIn: expiresIn as any });
    logger.info(`JWT token generated for user: ${userId}`);
    return token;
  }
  
  static generateAPIKey(secret: string, prefix: string = "h3"): string {
    const randomPart = Math.random().toString(36).substring(2, 15) + 
                      Math.random().toString(36).substring(2, 15);
    const apiKey = `${prefix}_${randomPart}`;
    logger.info(`API key generated with prefix: ${prefix}`);
    return apiKey;
  }
  
  static hashAPIKey(key: string, secret: string): string {
    return createHmac("sha256", secret).update(key).digest("hex");
  }
  
  static verifyAPIKey(key: string, storedHash: string, secret: string): boolean {
    const hash = this.hashAPIKey(key, secret);
    return hash === storedHash;
  }
}