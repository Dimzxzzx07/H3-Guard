#!/usr/bin/env node
import { Command } from "commander";
import { ConfigParser } from "./utils/ConfigParser";
import { FullConfig } from "./types";
import { logger } from "./utils/LoggerFactory";
import { CertificateLoader } from "./server/CertificateLoader";
import { createAuthStrategy } from "./auth/index";
import { RateLimiter } from "./middleware/RateLimiter";
import { BackendForwarder } from "./proxy/BackendForwarder";
import { QuicServer } from "./server/QuicServer";
import { TokenGenerator } from "./utils/TokenGenerator";
import * as dotenv from "dotenv";

dotenv.config();

const program = new Command();

program
  .name("h3-guard")
  .description("QUIC-Auth-Proxy - The Shield for HTTP/3 with TLS 1.3")
  .version("1.0.0");

program
  .command("start")
  .description("Start the proxy server")
  .option("-c, --config <path>", "Path to config file (yaml or json)")
  .option("-p, --port <port>", "Port to listen on", "443")
  .option("-t, --target <url>", "Backend target URL", "http://localhost:8080")
  .option("--no-auth", "Disable authentication for testing", false)
  .option("--host <host>", "Host to bind to", "0.0.0.0")
  .action(async (options) => {
    try {
      let config: FullConfig;
      
      if (options.config) {
        config = ConfigParser.parse(options.config);
      } else if (options.noAuth) {
        config = ConfigParser.createSimpleConfig({
          port: parseInt(options.port),
          host: options.host,
          target: options.target,
          secret: "no-auth-test-mode"
        });
        logger.warn("Running in NO-AUTH mode - DO NOT USE IN PRODUCTION");
      } else {
        config = ConfigParser.createSimpleConfig({
          port: parseInt(options.port),
          host: options.host,
          target: options.target
        });
      }
      
      const certLoader = new CertificateLoader(
        config.server.certs.key,
        config.server.certs.cert
      );
      
      let authStrategy;
      if (options.noAuth) {
        const { NoAuthStrategy } = require("./auth/AuthStrategy");
        authStrategy = new NoAuthStrategy();
      } else {
        authStrategy = createAuthStrategy(
          config.auth.strategy,
          config.auth.secret,
          config.auth.header_name
        );
      }
      
      const rateLimiter = new RateLimiter(
        config.rate_limit.max_requests,
        config.rate_limit.window_ms,
        10,
        300000
      );
      
      const backendForwarder = new BackendForwarder(
        config.backend.target,
        config.backend.timeout
      );
      
      const server = new QuicServer(
        config.server.port,
        config.server.host,
        certLoader,
        authStrategy,
        rateLimiter,
        backendForwarder
      );
      
      await server.start();
      
      process.on("SIGTERM", async () => {
        logger.info("SIGTERM received, shutting down...");
        await server.stop();
        process.exit(0);
      });
      
      process.on("SIGINT", async () => {
        logger.info("SIGINT received, shutting down...");
        await server.stop();
        process.exit(0);
      });
      
    } catch (error) {
      logger.error(`Failed to start: ${error}`);
      process.exit(1);
    }
  });

program
  .command("token")
  .description("Generate authentication tokens")
  .command("generate")
  .description("Generate a new token")
  .option("-u, --user <username>", "Username/ID for the token", "anonymous")
  .option("-e, --expiry <duration>", "Token expiry (e.g., 30d, 24h, 60m)", "30d")
  .option("-s, --secret <secret>", "JWT secret key")
  .option("--api-key", "Generate API key instead of JWT", false)
  .action(async (options) => {
    try {
      const secret = options.secret || process.env.JWT_SECRET || "default-secret-change-me";
      
      if (options.apiKey) {
        const apiKey = TokenGenerator.generateAPIKey(secret);
        console.log("API KEY GENERATED");
        console.log(`API Key: ${apiKey}`);
        console.log(`User: ${options.user}`);
        console.log("\nStore this key securely. It cannot be retrieved again.");
      } else {
        const token = TokenGenerator.generateJWT(options.user, secret, options.expiry);
        console.log("JWT TOKEN GENERATED");
        console.log(`Token: ${token}`);
        console.log(`User: ${options.user}`);
        console.log(`Expiry: ${options.expiry}`);
        console.log("\nUse with header: Authorization: Bearer <token>");
      }
    } catch (error) {
      logger.error(`Token generation failed: ${error}`);
      process.exit(1);
    }
  });

program
  .command("unblock <ip>")
  .description("Unblock an IP address from rate limiter")
  .action(async (ip) => {
    try {
      console.log(`Attempting to unblock IP: ${ip}`);
      console.log("Note: This requires the proxy to be running with root access");
      console.log("Manual iptables command: sudo iptables -D INPUT -s " + ip + " -p udp --dport 443 -j DROP");
    } catch (error) {
      logger.error(`Unblock failed: ${error}`);
    }
  });

program
  .command("status")
  .description("Show proxy status and statistics")
  .action(() => {
    console.log("\nH2-Guard Status");
    console.log("To check status, ensure the proxy is running and check logs:");
    console.log("  tail -f proxy-combined.log");
    console.log("  tail -f proxy-error.log");
    console.log("\nIPTables rules (if blocking enabled):");
    console.log("  sudo iptables -L INPUT -n -v | grep :443");
  });

program.parse();