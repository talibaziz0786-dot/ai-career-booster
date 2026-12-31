import type { Response } from "express";

import * as userAIProviderService from "../services/user-ai-provider.service.js";
import { EncryptionConfigurationError } from "../lib/encryption.js";
import { AIProviderError } from "../lib/ai/utils/AIErrors.js";
import type { AuthRequest } from "../middleware/auth.middleware.js";

/* ============================================================
   Get my AI provider settings (key is never returned)
============================================================ */

export const getMyAIProviderSettings = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const state =
      await userAIProviderService.getUserAIProviderSettings(userId);

    res.status(200).json({
      success: true,
      message: state.configured
        ? "AI provider settings found."
        : "No AI provider configured.",
      data: state,
    });
  } catch (error) {
    console.error("Get AI provider settings error:");

    res.status(500).json({
      success: false,
      message: "Unable to fetch AI provider settings.",
    });
  }
};

/* ============================================================
   Save / update my AI provider settings
============================================================ */

export const saveMyAIProviderSettings = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const { provider, apiKey } = req.body ?? {};

    const state =
      await userAIProviderService.saveUserAIProviderSettings(userId, {
        provider,
        apiKey,
      });

    res.status(200).json({
      success: true,
      message: "AI provider settings saved successfully.",
      data: state,
    });
  } catch (error) {
    if (
      error instanceof
      userAIProviderService.AIProviderSettingsError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    if (error instanceof EncryptionConfigurationError) {
      res.status(500).json({
        success: false,
        message:
          "AI provider encryption is not configured on the server.",
      });
      return;
    }

    console.error("Save AI provider settings error:");

    res.status(500).json({
      success: false,
      message: "Unable to save AI provider settings.",
    });
  }
};

/* ============================================================
   Remove my AI provider settings
============================================================ */

export const removeMyAIProviderSettings = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    await userAIProviderService.removeUserAIProviderSettings(userId);

    res.status(200).json({
      success: true,
      message: "AI provider settings removed successfully.",
    });
  } catch (error) {
    if (
      error instanceof
      userAIProviderService.AIProviderSettingsError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Remove AI provider settings error:");

    res.status(500).json({
      success: false,
      message: "Unable to remove AI provider settings.",
    });
  }
};

/* ============================================================
   Test connection with my API key (key is never logged or returned)
============================================================ */

export const testMyAIProviderConnection = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  const { provider } = req.body ?? {};

  try {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (
      !userAIProviderService.isSupportedProvider(provider)
    ) {
      res.status(400).json({
        success: false,
        message: "Unsupported AI provider.",
      });
      return;
    }

    await userAIProviderService.testUserProviderConnection(
      userId,
      provider
    );

    res.status(200).json({
      success: true,
      message: "AI provider connection test successful.",
      data: { provider },
    });
  } catch (error) {
    if (
      error instanceof
      userAIProviderService.AIProviderSettingsError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    if (error instanceof EncryptionConfigurationError) {
      res.status(500).json({
        success: false,
        message:
          "AI provider encryption is not configured on the server.",
      });
      return;
    }

    if (error instanceof AIProviderError) {
      /*
       * Provider errors are sanitized before they reach the client:
       * never return raw provider error text (it may leak key-related
       * details or upstream internals).
       */
      res.status(error.status ?? 502).json({
        success: false,
        message:
          "Unable to connect to the AI provider. Please verify your API key and try again.",
        data: { provider, code: error.code },
      });
      return;
    }

    console.error("Test AI provider connection error:");

    res.status(502).json({
      success: false,
      message:
        "Unable to connect to the AI provider. Please verify your API key and try again.",
    });
  }
};