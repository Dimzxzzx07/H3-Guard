import { IncomingMessage, ServerResponse } from "http";
import { AuthStrategy, AuthRequest } from "../auth/AuthStrategy";
import { RateLimiter } from "../middleware/RateLimiter";
import { BackendForwarder } from "../proxy/BackendForwarder";
import { logger } from "../utils/LoggerFactory";

export class ConnectionHandler {
  private authStrategy: AuthStrategy;
  private rateLimiter: RateLimiter;
  private backendForwarder: BackendForwarder;

  constructor(authStrategy: AuthStrategy, rateLimiter: RateLimiter, backendForwarder: BackendForwarder) {
    this.authStrategy = authStrategy;
    this.rateLimiter = rateLimiter;
    this.backendForwarder = backendForwarder;
  }

  async handle(req: IncomingMessage, res: ServerResponse, clientIp: string): Promise<void> {
    const isBlocked = await this.rateLimiter.isBlocked(clientIp);
    
    if (isBlocked) {
      logger.warn(`Blocked request from ${clientIp} - IP is banned`);
      res.writeHead(403);
      res.end("Forbidden: IP is blocked due to suspicious activity");
      return;
    }

    const allowed = await this.rateLimiter.recordRequest(clientIp);
    
    if (!allowed) {
      logger.warn(`Rate limit exceeded for ${clientIp}`);
      res.writeHead(429);
      res.end("Too Many Requests");
      return;
    }

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (value) {
        headers[key] = Array.isArray(value) ? value[0] : value;
      }
    }

    const authRequest: AuthRequest = {
      headers: headers,
      method: req.method || "GET",
      url: req.url || "/",
      connectionId: clientIp
    };

    const authResult = await this.authStrategy.authenticate(authRequest);
    
    if (!authResult.success) {
      logger.warn(`Auth failed for ${clientIp}: ${authResult.error}`);
      await this.rateLimiter.recordFailedHandshake(clientIp);
      res.writeHead(401);
      res.end(`Unauthorized: ${authResult.error}`);
      return;
    }

    logger.info(`Authenticated request from ${clientIp} - User: ${authResult.userId}`);
    
    await this.backendForwarder.forward(req, res, authResult);
  }
}