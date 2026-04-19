import * as jwt from "jsonwebtoken";
import { AuthStrategy, AuthRequest, AuthResult } from "./AuthStrategy";
import { logger } from "../utils/LoggerFactory";

export class JwtStrategy implements AuthStrategy {
  public name = "jwt";
  private secret: string;
  private headerName: string;
  
  constructor(secret: string, headerName: string = "Authorization") {
    this.secret = secret;
    this.headerName = headerName.toLowerCase();
  }
  
  async authenticate(request: AuthRequest): Promise<AuthResult> {
    try {
      let token: string | undefined;
      
      for (const [key, value] of Object.entries(request.headers)) {
        if (key.toLowerCase() === this.headerName) {
          token = value;
          break;
        }
      }
      
      if (!token) {
        return {
          success: false,
          error: "Missing authorization header"
        };
      }
      
      if (token.startsWith("Bearer ")) {
        token = token.substring(7);
      }
      
      const decoded = jwt.verify(token, this.secret) as any;
      
      return {
        success: true,
        userId: decoded.sub || decoded.userId || "unknown",
        metadata: { decoded }
      };
    } catch (error: any) {
      logger.error(`JWT auth failed: ${error.message}`);
      return {
        success: false,
        error: `Invalid token: ${error.message}`
      };
    }
  }
}