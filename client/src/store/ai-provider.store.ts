import axios from "axios";
import { create } from "zustand";

import {
  getMyAIProviderSettings,
  saveMyAIProviderSettings,
  removeMyAIProviderSettings,
  testAIProviderConnection,
  type AIProvider,
  type AIProviderSettingsData,
} from "../api/ai-provider.api";

/* ============================================================
   AI Provider Store

   NOTE: The raw API key is NEVER stored here (or in localStorage).
   Only non-secret status/metadata is kept transiently in memory.
============================================================ */

function safeSettingsError(error: unknown, fallback: string): string {
  if (axios.isAxiosError<{ message?: string }>(error)) return error.response?.data?.message ?? fallback;
  return fallback;
}

interface AIProviderState {
  data: AIProviderSettingsData;

  status: "idle" | "saving" | "removing" | "testing";

  error: string | null;

  fetchSettings: () => Promise<void>;

  saveSettings: (
    payload: { provider: AIProvider; apiKey: string }
  ) => Promise<void>;

  removeSettings: () => Promise<void>;

  testConnection: (provider: AIProvider) => Promise<void>;

  clearError: () => void;
}

/* ============================================================
   Store
============================================================ */

export const useAIProviderStore =
  create<AIProviderState>((set) => ({
    /* ===================================================
       Initial State
    =================================================== */

    data: {
      configured: false,
    },

    status: "idle",

    error: null,

    /* ===================================================
       Fetch Settings
    =================================================== */

    fetchSettings: async (): Promise<void> => {
      set({ status: "idle", error: null });

      try {
        const response = await getMyAIProviderSettings();

        set({
          data: response.data,
          error: null,
        });
      } catch (error) {
        const message =
          safeSettingsError(error, "Unable to fetch AI provider settings.");

        set({ error: message });

        throw error;
      }
    },

    /* ===================================================
       Save Settings
    =================================================== */

    saveSettings: async (
      payload
    ): Promise<void> => {
      set({ status: "saving", error: null });

      try {
        const response = await saveMyAIProviderSettings(payload);

        set({
          data: response.data ?? {
            configured: true,
            provider: payload.provider,
          },
          error: null,
          status: "idle",
        });
      } catch (error) {
        const message =
          safeSettingsError(error, "Unable to save AI provider settings.");

        set({
          error: message,
          status: "idle",
        });

        throw error;
      }
    },

    /* ===================================================
       Remove Settings
    =================================================== */

    removeSettings: async (): Promise<void> => {
      set({ status: "removing", error: null });

      try {
        await removeMyAIProviderSettings();

        set({
          data: { configured: false },
          error: null,
          status: "idle",
        });
      } catch (error) {
        const message =
          safeSettingsError(error, "Unable to remove AI provider settings.");

        set({
          error: message,
          status: "idle",
        });

        throw error;
      }
    },

    /* ===================================================
       Test Connection
    =================================================== */

    testConnection: async (
      provider: AIProvider
    ): Promise<void> => {
      set({ status: "testing", error: null });

      try {
        await testAIProviderConnection(provider);

        set({ status: "idle", error: null });
      } catch (error) {
        const message =
          safeSettingsError(error, "Connection test failed.");

        set({
          error: message,
          status: "idle",
        });

        throw error;
      }
    },

    /* ===================================================
       Clear Error
    =================================================== */

    clearError: (): void => {
      set({ error: null });
    },
  }));