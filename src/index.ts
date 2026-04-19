import { QuicServer } from "./server/QuicServer";
import { CertificateLoader } from "./server/CertificateLoader";
import { createAuthStrategy } from "./auth/index";
import { RateLimiter } from "./middleware/RateLimiter";
import { BackendForwarder } from "./proxy/BackendForwarder";
import { ConfigParser } from "./utils/ConfigParser";
import { logger } from "./utils/LoggerFactory";

export {
  QuicServer,
  CertificateLoader,
  createAuthStrategy,
  RateLimiter,
  BackendForwarder,
  ConfigParser,
  logger
};

export default {
  QuicServer,
  CertificateLoader,
  createAuthStrategy,
  RateLimiter,
  BackendForwarder,
  ConfigParser,
  logger
};