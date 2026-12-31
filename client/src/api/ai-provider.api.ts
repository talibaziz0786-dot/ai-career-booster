import { api } from "../lib/axios";

/* ============================================================
   Types
============================================================ */

export const AI_PROVIDERS = ["openai", "gemini", "openrouter", "groq", "mistral", "deepseek", "xai", "cerebras", "fireworks", "sambanova"] as const;
export type AIProvider = typeof AI_PROVIDERS[number];

export interface AIProviderSettingsData {
  configured: boolean;
  provider?: AIProvider;
  maskedSuffix?: string;
  updatedAt?: string;
}

export interface AIProviderSettingsResponse {
  success: boolean;
  message?: string;
  data: AIProviderSettingsData;
}

export interface AIProviderActionResponse {
  success: boolean;
  message: string;
  data?: AIProviderSettingsData;
}

export type SaveAIProviderSettingsPayload = {
  provider: AIProvider;
  apiKey: string;
};

export type TestAIProviderConnectionResponse = {
  success: boolean;
  message: string;
  provider?: AIProvider;
};

/* ============================================================
   Get my AI provider settings (key is never returned by server)
============================================================ */

export async function getMyAIProviderSettings(): Promise<AIProviderSettingsResponse> {
  const { data } =
    await api.get<AIProviderSettingsResponse>(
      "/api/settings/ai-provider/me"
    );

  return data;
}

/* ============================================================
   Save / update my AI provider settings
============================================================ */

export async function saveMyAIProviderSettings(
  payload: SaveAIProviderSettingsPayload
): Promise<AIProviderActionResponse> {
  const { data } =
    await api.put<AIProviderActionResponse>(
      "/api/settings/ai-provider/me",
      payload
    );

  return data;
}

/* ============================================================
   Remove my AI provider settings
============================================================ */

export async function removeMyAIProviderSettings(): Promise<AIProviderActionResponse> {
  const { data } =
    await api.delete<AIProviderActionResponse>(
      "/api/settings/ai-provider/me"
    );

  return data;
}

/* ============================================================
   Test connection with my API key
============================================================ */

export async function testAIProviderConnection(
  provider: AIProvider
): Promise<TestAIProviderConnectionResponse> {
  const { data } =
    await api.post<TestAIProviderConnectionResponse>(
      "/api/settings/ai-provider/test",
      { provider }
    );

  return data;
}