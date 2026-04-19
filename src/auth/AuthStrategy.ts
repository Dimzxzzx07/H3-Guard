export interface AuthRequest {
  headers: Record<string, string>;
  method: string;
  url: string;
  connectionId: string;
}

export interface AuthResult {
  success: boolean;
  userId?: string;
  error?: string;
  metadata?: Record<string, any>;
}

export interface AuthStrategy {
  name: string;
  authenticate(request: AuthRequest): Promise<AuthResult>;
}

export class NoAuthStrategy implements AuthStrategy {
  public name = "no-auth";
  
  async authenticate(request: AuthRequest): Promise<AuthResult> {
    return {
      success: true,
      userId: "anonymous",
      metadata: { mode: "no-auth-testing" }
    };
  }
}