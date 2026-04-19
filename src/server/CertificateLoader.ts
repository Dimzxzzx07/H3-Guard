import fs from "fs";
import tls from "tls";
import { logger } from "../utils/LoggerFactory";

export class CertificateLoader {
  private keyPath: string;
  private certPath: string;
  private keyCache: Buffer | null = null;
  private certCache: Buffer | null = null;
  private lastLoadTime: number = 0;
  private reloadInterval: number = 86400000;

  constructor(keyPath: string, certPath: string) {
    this.keyPath = keyPath;
    this.certPath = certPath;
    this.loadCertificates();
    setInterval(() => this.loadCertificates(), this.reloadInterval);
  }

  private loadCertificates(): void {
    try {
      this.keyCache = fs.readFileSync(this.keyPath);
      this.certCache = fs.readFileSync(this.certPath);
      this.lastLoadTime = Date.now();
      logger.info(`Certificates loaded from ${this.keyPath} and ${this.certPath}`);
    } catch (error) {
      logger.error(`Failed to load certificates: ${error}`);
    }
  }

  public getSecureContext(): tls.SecureContext {
    if (!this.keyCache || !this.certCache) {
      throw new Error("Certificates not loaded");
    }
    
    return tls.createSecureContext({
      key: this.keyCache,
      cert: this.certCache,
      minVersion: "TLSv1.3",
      maxVersion: "TLSv1.3",
      ciphers: "TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256"
    });
  }

  public getKey(): Buffer | null {
    return this.keyCache;
  }

  public getCert(): Buffer | null {
    return this.certCache;
  }
}