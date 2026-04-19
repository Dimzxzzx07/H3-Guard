import { IncomingMessage, ServerResponse } from "http";
import { logger } from "../utils/LoggerFactory";

export class RequestLogger {
  static log(req: IncomingMessage, res: ServerResponse, durationMs: number, userId?: string): void {
    const method = req.method || "UNKNOWN";
    const url = req.url || "/";
    const statusCode = res.statusCode || 0;
    const userAgent = req.headers["user-agent"] || "-";
    const clientIp = req.socket.remoteAddress || "unknown";
    
    const logMessage = `${clientIp} - ${userId || "anonymous"} [${method}] ${url} ${statusCode} ${durationMs}ms "${userAgent}"`;
    
    if (statusCode >= 500) {
      logger.error(logMessage);
    } else if (statusCode >= 400) {
      logger.warn(logMessage);
    } else {
      logger.info(logMessage);
    }
  }
  
  static logHandshake(clientIp: string, success: boolean, reason?: string): void {
    if (success) {
      logger.info(`Handshake SUCCESS from ${clientIp}`);
    } else {
      logger.warn(`Handshake FAILED from ${clientIp} - ${reason || "unknown reason"}`);
    }
  }
  
  static logBlockedIP(ip: string, reason: string): void {
    logger.warn(`IP BLOCKED: ${ip} - ${reason}`);
  }
}