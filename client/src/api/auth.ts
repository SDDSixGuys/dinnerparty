import { HttpClient, httpClient } from "./http";
import type { User, UserPreferences } from "./types";

export interface AuthConfig {
  providers: string[];
  googleClientId?: string;
}

export class AuthApiClient {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  config() {
    return this.http.json<AuthConfig>("/api/auth/config");
  }

  nonce() {
    return this.http.json<{ nonce: string }>("/api/auth/nonce");
  }

  signIn(provider: string, credential: string) {
    return this.http.json<{ user: User }>("/api/auth/sign-in", {
      method: "POST",
      body: JSON.stringify({ provider, credential }),
    });
  }

  logout() {
    return this.http.json<{ message: string }>("/api/auth/logout", { method: "POST" });
  }

  me() {
    return this.http.json<{ user: User }>("/api/me");
  }

  updateProfile(data: { displayName: string }) {
    return this.http.json<{ user: User }>("/api/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  updatePreferences(patch: Partial<UserPreferences>) {
    return this.http.json<{ preferences: UserPreferences }>("/api/me/preferences", {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  }

  signOutEverywhere() {
    return this.http.json<{ message: string }>("/api/me/sign-out-everywhere", { method: "POST" });
  }

  deleteAccount() {
    return this.http.json<{ message: string }>("/api/me", { method: "DELETE" });
  }
}

export const authApiClient = new AuthApiClient(httpClient);
