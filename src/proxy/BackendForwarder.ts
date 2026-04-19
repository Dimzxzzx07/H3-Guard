import { IncomingMessage, ServerResponse, request as httpRequest } from "http";
import { request as httpsRequest } from "https";
import { URL } from "url";
import { AuthResult } from "../auth/AuthStrategy";
import { logger } from "../utils/LoggerFactory";
import { Validator } from "../middleware/Validator";

export class BackendForwarder {
  private target: string;
  private timeout: number;
  private socketPath?: string;

  constructor(target: string, timeout: number, socketPath?: string) {
    this.target = target;
    this.timeout = timeout;
    this.socketPath = socketPath;
  }

  async forward(req: IncomingMessage, res: ServerResponse, authResult: AuthResult): Promise<void> {
    const startTime = Date.now();
    
    try {
      const validation = Validator.validateRequest(req);
      if (!validation.valid) {
        res.writeHead(400);
        res.end(validation.error);
        return;
      }

      const targetUrl = this.buildTargetUrl(req.url || "/");
      const headers = this.buildHeaders(req, authResult);
      
      const proxyReq = (targetUrl.protocol === "https:" ? httpsRequest : httpRequest)(
        {
          hostname: targetUrl.hostname,
          port: targetUrl.port,
          path: targetUrl.pathname + targetUrl.search,
          method: req.method,
          headers: headers,
          timeout: this.timeout
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
          proxyRes.pipe(res, { end: true });
          
          const duration = Date.now() - startTime;
          logger.info(`Forwarded ${req.method} ${req.url} -> ${targetUrl.href} (${duration}ms)`);
        }
      );

      proxyReq.on("error", (error) => {
        logger.error(`Backend connection error: ${error.message}`);
        res.writeHead(502);
        res.end("Bad Gateway: Backend unreachable");
      });

      proxyReq.on("timeout", () => {
        proxyReq.destroy();
        res.writeHead(504);
        res.end("Gateway Timeout");
      });

      if (req.method === "POST" || req.method === "PUT" || req.method === "PATCH") {
        req.pipe(proxyReq, { end: true });
      } else {
        proxyReq.end();
      }
      
    } catch (error) {
      logger.error(`Forwarding error: ${error}`);
      res.writeHead(500);
      res.end("Internal Server Error");
    }
  }

  private buildTargetUrl(path: string): URL {
    const sanitizedPath = Validator.sanitizePath(path);
    const baseUrl = this.target.endsWith("/") ? this.target.slice(0, -1) : this.target;
    const fullUrl = baseUrl + sanitizedPath;
    return new URL(fullUrl);
  }

  private buildHeaders(req: IncomingMessage, authResult: AuthResult): Record<string, string> {
    const headers: Record<string, string> = {};
    
    for (const [key, value] of Object.entries(req.headers)) {
      if (value && !["connection", "host", "authorization", "x-api-key"].includes(key.toLowerCase())) {
        headers[key] = Array.isArray(value) ? value[0] : value;
      }
    }
    
    headers["x-authenticated-user"] = authResult.userId || "unknown";
    headers["x-auth-method"] = authResult.metadata?.decoded ? "jwt" : "api-key";
    headers["x-forwarded-for"] = req.socket.remoteAddress || "";
    headers["x-forwarded-proto"] = "https";
    headers["x-proxy-version"] = "QUIC-Auth-Proxy/1.0";
    
    return headers;
  }
}