import { logger } from "../utils/LoggerFactory";
import { exec } from "child_process";
import { promisify } from "util";
const execAsync = promisify(exec);

interface RateRecord {
  count: number;
  firstSeen: number;
  lastSeen: number;
  failedHandshakes: number;
  isBlocked: boolean;
  blockedAt?: number;
}

export class RateLimiter {
  private records: Map<string, RateRecord> = new Map();
  private maxRequests: number;
  private windowMs: number;
  private maxFailedHandshakes: number;
  private banDurationMs: number;
  private hasRootAccess: boolean = false;
  private ipTablesEnabled: boolean = false;

  constructor(maxRequests: number, windowMs: number, maxFailedHandshakes: number = 10, banDurationMs: number = 300000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxFailedHandshakes = maxFailedHandshakes;
    this.banDurationMs = banDurationMs;
    this.checkRootAccess();
    setInterval(() => this.cleanupExpired(), 60000);
  }

  private async checkRootAccess(): Promise<void> {
    try {
      const { stdout } = await execAsync("id -u");
      if (parseInt(stdout.trim()) === 0) {
        this.hasRootAccess = true;
        await this.checkIPTables();
        logger.info("RateLimiter has root access - IP blocking enabled");
      } else {
        logger.warn("RateLimiter no root access - IP blocking disabled");
      }
    } catch (error) {
      logger.error("Failed to check root access");
    }
  }

  private async checkIPTables(): Promise<void> {
    try {
      await execAsync("iptables --version");
      this.ipTablesEnabled = true;
      logger.info("IPTables detected - kernel-level blocking available");
    } catch (error) {
      this.ipTablesEnabled = false;
      logger.warn("IPTables not available");
    }
  }

  private async blockIPKernel(ip: string): Promise<void> {
    if (!this.hasRootAccess || !this.ipTablesEnabled) return;
    
    try {
      await execAsync(`iptables -A INPUT -s ${ip} -p udp --dport 443 -j DROP 2>/dev/null`);
      logger.info(`IP ${ip} blocked at kernel level via iptables`);
    } catch (error) {
      logger.error(`Failed to block IP ${ip} at kernel level`);
    }
  }

  private async unblockIPKernel(ip: string): Promise<void> {
    if (!this.hasRootAccess || !this.ipTablesEnabled) return;
    
    try {
      await execAsync(`iptables -D INPUT -s ${ip} -p udp --dport 443 -j DROP 2>/dev/null`);
      logger.info(`IP ${ip} unblocked from kernel level`);
    } catch (error) {
    }
  }

  public async recordRequest(ip: string): Promise<boolean> {
    const now = Date.now();
    let record = this.records.get(ip);
    
    if (!record) {
      record = {
        count: 1,
        firstSeen: now,
        lastSeen: now,
        failedHandshakes: 0,
        isBlocked: false
      };
      this.records.set(ip, record);
      return true;
    }
    
    if (record.isBlocked) {
      if (record.blockedAt && (now - record.blockedAt) > this.banDurationMs) {
        record.isBlocked = false;
        record.count = 1;
        record.failedHandshakes = 0;
        record.firstSeen = now;
        record.lastSeen = now;
        await this.unblockIPKernel(ip);
        logger.info(`IP ${ip} automatically unblocked after ban duration`);
        return true;
      }
      return false;
    }
    
    if ((now - record.firstSeen) > this.windowMs) {
      record.count = 1;
      record.firstSeen = now;
    } else {
      record.count++;
    }
    
    record.lastSeen = now;
    
    if (record.count > this.maxRequests) {
      await this.blockIP(ip, "rate_limit_exceeded");
      return false;
    }
    
    return true;
  }

  public async recordFailedHandshake(ip: string): Promise<void> {
    const now = Date.now();
    let record = this.records.get(ip);
    
    if (!record) {
      record = {
        count: 0,
        firstSeen: now,
        lastSeen: now,
        failedHandshakes: 1,
        isBlocked: false
      };
      this.records.set(ip, record);
      return;
    }
    
    if (record.isBlocked) return;
    
    record.failedHandshakes++;
    record.lastSeen = now;
    
    if (record.failedHandshakes >= this.maxFailedHandshakes) {
      await this.blockIP(ip, "ip_shuffling_detected");
    }
  }

  private async blockIP(ip: string, reason: string): Promise<void> {
    const record = this.records.get(ip);
    if (!record || record.isBlocked) return;
    
    record.isBlocked = true;
    record.blockedAt = Date.now();
    
    logger.warn(`IP ${ip} blocked - reason: ${reason}`);
    
    await this.blockIPKernel(ip);
  }

  public async isBlocked(ip: string): Promise<boolean> {
    const record = this.records.get(ip);
    if (!record) return false;
    
    if (record.isBlocked && record.blockedAt) {
      if ((Date.now() - record.blockedAt) > this.banDurationMs) {
        record.isBlocked = false;
        record.count = 0;
        record.failedHandshakes = 0;
        await this.unblockIPKernel(ip);
        return false;
      }
      return true;
    }
    
    return false;
  }

  public getStats(ip: string): RateRecord | undefined {
    return this.records.get(ip);
  }

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [ip, record] of this.records.entries()) {
      if (!record.isBlocked && (now - record.lastSeen) > this.windowMs * 2) {
        this.records.delete(ip);
      }
    }
  }

  public async unblockIP(ip: string): Promise<boolean> {
    const record = this.records.get(ip);
    if (record && record.isBlocked) {
      record.isBlocked = false;
      record.count = 0;
      record.failedHandshakes = 0;
      await this.unblockIPKernel(ip);
      logger.info(`IP ${ip} manually unblocked`);
      return true;
    }
    return false;
  }
}