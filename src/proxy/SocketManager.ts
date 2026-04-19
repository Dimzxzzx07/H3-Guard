import { createServer, Socket } from "net";
import { logger } from "../utils/LoggerFactory";

export class SocketManager {
  private socketServer: any;
  private socketPath: string;
  private connections: Map<string, Socket>;

  constructor(socketPath: string) {
    this.socketPath = socketPath;
    this.connections = new Map();
    this.socketServer = null;
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socketServer = createServer((socket: Socket) => {
        this.handleSocketConnection(socket);
      });

      this.socketServer.listen(this.socketPath, () => {
        logger.info(`Unix socket listening on ${this.socketPath}`);
        resolve();
      });

      this.socketServer.on("error", (error: Error) => {
        logger.error(`Socket server error: ${error.message}`);
        reject(error);
      });
    });
  }

  private handleSocketConnection(socket: Socket): void {
    const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
    this.connections.set(clientId, socket);
    
    logger.debug(`Socket connection established: ${clientId}`);
    
    socket.on("close", () => {
      this.connections.delete(clientId);
      logger.debug(`Socket connection closed: ${clientId}`);
    });
    
    socket.on("error", (error) => {
      logger.error(`Socket error for ${clientId}: ${error.message}`);
      this.connections.delete(clientId);
    });
  }

  getSocket(): string {
    return this.socketPath;
  }

  async stop(): Promise<void> {
    if (this.socketServer) {
      for (const [id, socket] of this.connections.entries()) {
        socket.destroy();
      }
      this.connections.clear();
      
      this.socketServer.close();
      logger.info("Unix socket server stopped");
    }
  }
}