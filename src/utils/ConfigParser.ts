import fs from "fs";
import path from "path";
import yaml from "yaml";
import { FullConfig } from "../types";
import { logger } from "./LoggerFactory";

export { FullConfig } from "../types";

export class ConfigParser {
  static parse(configPath: string): FullConfig {
    try {
      const ext = path.extname(configPath);
      const fileContent = fs.readFileSync(configPath, "utf8");
      
      let config: any;
      if (ext === ".yaml" || ext === ".yml") {
        config = yaml.parse(fileContent);
      } else if (ext === ".json") {
        config = JSON.parse(fileContent);
      } else {
        throw new Error("Unsupported config format. Use .yaml or .json");
      }
      
      ConfigParser.validate(config);
      logger.info(`Configuration loaded from ${configPath}`);
      return config as FullConfig;
    } catch (error) {
      logger.error(`Failed to load config: ${error}`);
      throw error;
    }
  }
  
  static createSimpleConfig(options: any): FullConfig {
    return {
      server: {
        port: options.port || 443,
        host: options.host || "0.0.0.0",
        certs: {
          key: options.key || "./certs/privkey.pem",
          cert: options.cert || "./certs/fullchain.pem"
        }
      },
      auth: {
        strategy: "jwt",
        secret: options.secret || "temp-secret-key",
        header_name: "Authorization"
      },
      rate_limit: {
        max_requests: options.maxRequests || 100,
        window_ms: options.windowMs || 60000
      },
      backend: {
        target: options.target || "http://localhost:8080",
        timeout: options.timeout || 5000
      }
    };
  }
  
  private static validate(config: any): void {
    if (!config.server) throw new Error("Missing server config");
    if (!config.server.certs) throw new Error("Missing certs config");
    if (!config.auth) throw new Error("Missing auth config");
    if (!config.auth.secret) throw new Error("Missing auth secret");
    if (!config.backend) throw new Error("Missing backend config");
    if (!config.backend.target) throw new Error("Missing backend target");
  }
}