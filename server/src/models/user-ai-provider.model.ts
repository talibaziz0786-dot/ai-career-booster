import mongoose, {
  Schema,
  type Model,
} from "mongoose";

/* ============================================================
   Per-user AI provider settings
============================================================ */

import { AI_PROVIDERS } from "../lib/ai/providers/provider-catalog.js";
import type { AIProviderName } from "../lib/ai/types/provider.types.js";
export type UserAIProvider = AIProviderName;

export interface IUserAIProviderSettings {
  user: mongoose.Types.ObjectId;
  provider: UserAIProvider;
  apiKeyEncrypted: string;
  apiKeySuffix?: string;
  createdAt?: Date;
  updatedAt?: Date;
  _id: mongoose.Types.ObjectId;
}

const userAIProviderSettingsSchema =
  new Schema<IUserAIProviderSettings>(
    {
      user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true,
        index: true,
      },

      provider: {
        type: String,
        required: true,
        enum: [...AI_PROVIDERS],
      },

      /*
       * AES-256-GCM encrypted API key. Never store plaintext.
       */
      apiKeyEncrypted: {
        type: String,
        required: true,
      },

      /*
       * Non-secret masked suffix (last 4 characters) used for display only.
       */
      apiKeySuffix: {
        type: String,
        maxlength: 8,
      },
    },
    {
      timestamps: true,
    }
  );

const UserAIProviderSettings: Model<IUserAIProviderSettings> =
  mongoose.model<IUserAIProviderSettings>(
    "UserAIProviderSettings",
    userAIProviderSettingsSchema
  );

export default UserAIProviderSettings;
