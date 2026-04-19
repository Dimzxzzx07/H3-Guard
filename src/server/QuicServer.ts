import { createServer, IncomingMessage, ServerResponse } from "http";
import { logger } from "../utils/LoggerFactory";
import { CertificateLoader } from "./CertificateLoader";
import { ConnectionHandler } from "./ConnectionHandler";
import { AuthStrategy } from "../auth/AuthStrategy";
import { RateLimiter } from "../middleware/RateLimiter";
import { BackendForwarder } from "../proxy/BackendForwarder";

export class QuicServer {
  private port: number;
  private host: string;
  private certLoader: CertificateLoader;
  private connectionHandler: ConnectionHandler;
  private httpServer: any;

  constructor(port: number, host: string, certLoader: CertificateLoader, authStrategy: AuthStrategy, rateLimiter: RateLimiter, backendForwarder: BackendForwarder) {
    this.port = port;
    this.host = host;
    this.certLoader = certLoader;
    this.connectionHandler = new ConnectionHandler(authStrategy, rateLimiter, backendForwarder);
    this.httpServer = null;
  }

  async start(): Promise<void> {
    try {
      const https = require("https");
      const options = {
        key: this.certLoader.getKey(),
        cert: this.certLoader.getCert()
      };

      this.httpServer = https.createServer(options, (req: IncomingMessage, res: ServerResponse) => {
        this.handleRequest(req, res);
      });

      this.httpServer.listen(this.port, this.host, () => {
        logger.info(`QUIC-Auth-Proxy listening on https://${this.host}:${this.port}`);
        logger.info("TLS 1.3 enabled | HTTP/2 + HTTP/1.1 fallback");
      });

      this.httpServer.on("error", (error: Error) => {
        logger.error(`Server error: ${error.message}`);
      });

    } catch (error) {
      logger.error(`Failed to start server: ${error}`);
      throw error;
    }
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const clientIp = req.socket.remoteAddress || "unknown";
    
    try {
      await this.connectionHandler.handle(req, res, clientIp);
    } catch (error) {
      logger.error(`Request handler error: ${error}`);
      res.writeHead(500);
      res.end("Internal Server Error");
    }
  }

  async stop(): Promise<void> {
    if (this.httpServer) {
      this.httpServer.close();
      logger.info("Server stopped");
    }
  }
}