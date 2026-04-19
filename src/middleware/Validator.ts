import { IncomingMessage } from "http";

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export class Validator {
  static validateRequest(req: IncomingMessage): ValidationResult {
    if (!req.url) {
      return { valid: false, error: "Missing URL" };
    }

    if (req.url.length > 8192) {
      return { valid: false, error: "URL too long" };
    }

    const method = req.method || "";
    const allowedMethods = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"];
    
    if (!allowedMethods.includes(method)) {
      return { valid: false, error: `Invalid method: ${method}` };
    }

    const headers = req.headers;
    const contentLength = parseInt(headers["content-length"] || "0");
    
    if (contentLength > 104857600) {
      return { valid: false, error: "Request body too large (max 100MB)" };
    }

    const host = headers.host;
    if (!host || host.length > 255) {
      return { valid: false, error: "Invalid or missing Host header" };
    }

    return { valid: true };
  }

  static sanitizePath(path: string): string {
    const decoded = decodeURIComponent(path);
    const normalized = decoded.replace(/\.\./g, "");
    return normalized.replace(/[^\w\-/.:]/g, "");
  }

  static validateIP(ip: string): boolean {
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
    const ipv6Regex = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
    
    if (ipv4Regex.test(ip)) {
      const parts = ip.split(".");
      return parts.every(part => {
        const num = parseInt(part, 10);
        return num >= 0 && num <= 255;
      });
    }
    
    return ipv6Regex.test(ip) || ip === "localhost" || ip === "::1";
  }
}