import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "react-hot-toast";
import {
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  Save,
  Trash2,
  CheckCircle,
  Clock,
} from "lucide-react";

import Button from "../ui/Button";
import { useAIProviderStore } from "../../store/ai-provider.store";
import { AI_PROVIDERS } from "../../api/ai-provider.api";
import { getUsage } from "../../api/usage.api";

/* ============================================================
   Constants
============================================================ */

const PROVIDERS = AI_PROVIDERS.map(value => ({ value, label: ({ openai: "OpenAI", gemini: "Google Gemini", openrouter: "OpenRouter", groq: "Groq", mistral: "Mistral", deepseek: "DeepSeek", xai: "xAI", cerebras: "Cerebras", fireworks: "Fireworks AI", sambanova: "SambaNova" })[value], description: "Use your own provider API key." }));

const MAX_API_KEY_LENGTH = 4096;

/* ============================================================
   Validation
============================================================ */

const settingsSchema = z.object({
  provider: z.enum(
    AI_PROVIDERS,
    "Please select an AI provider."
  ),

  apiKey: z
    .string()
    .min(10, "API key appears to be too short.")
    .max(MAX_API_KEY_LENGTH, "API key is too long.")
    .trim(),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

/* ============================================================
   AI Provider Settings Section
============================================================ */

export function AIProviderSettings() {
  const {
    data,
    status,
    error,
    clearError,
    fetchSettings,
    saveSettings,
    removeSettings,
    testConnection,
  } = useAIProviderStore();

  const [showKey, setShowKey] = useState(false);
  const [usage, setUsage] = useState<{
    freeTasksToday: number;
    plan: string;
  } | null>(null);

  const configured = data.configured === true;

  useEffect(() => {
    void fetchSettings().catch(() => {});

    const loadUsage = async () => {
      try {
        const usageData = await getUsage();
        setUsage({
          freeTasksToday: usageData.usage.freeTasksToday,
          plan: usageData.plan,
        });
      } catch {
        // Usage fetch failure is non-fatal for settings UI.
      }
    };

    void loadUsage();
  }, [fetchSettings]);

  const freeTasksRemaining = usage
    ? Math.max(0, 1 - usage.freeTasksToday)
    : 1;
  const hasUserKey = configured;
  const canUseFreeTask = freeTasksRemaining > 0;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      provider: "openai",
      apiKey: "",
    },
  });

  const isSubmitting =
    status === "saving" ||
    status === "removing" ||
    status === "testing";

  const onSave = handleSubmit(async (values) => {
    try {
      await saveSettings({
        provider: values.provider,
        apiKey: values.apiKey,
      });

      reset({
        provider: values.provider,
        apiKey: "",
      });

      setShowKey(false);

      toast.success("AI provider settings saved successfully.");
    } catch {
      // Error message is already available in the store.
    }
  });

  const onRemove = async () => {
    if (
      !window.confirm(
        "Remove your AI provider API key? This action cannot be undone."
      )
    ) {
      return;
    }

    try {
      await removeSettings();

      reset({
        provider: "openai",
        apiKey: "",
      });

      setShowKey(false);

      toast.success("AI provider API key removed successfully.");
    } catch {
      // Error message is already available in the store.
    }
  };

  const onTest = async () => {
    const provider = data.provider;

    if (!provider) {
      toast.error(
        "Please select and save a provider before testing the connection."
      );

      return;
    }

    try {
      await testConnection(provider);

      toast.success("AI provider connection tested successfully.");
    } catch {
      // Error message is already available in the store.
    }
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-slate-900">
        <div className="flex items-center gap-3 mb-2">
          <ShieldCheck
            className="h-5 w-5 text-cyan-600 dark:text-cyan-400"
            aria-hidden="true"
          />
          <h2 className="font-semibold text-slate-900 dark:text-white">
            AI Provider Settings
          </h2>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
          Apne AI provider aur API key configure karein taaki aapki own key se
          CareerBoost AI features chal sakein. Agar aap koi key nahi jodte, toh
          aapko har roz sirf 1 free AI task milegi (server-side AI configuration
          par). Zyada tasks ke liye paid subscription lein.
        </p>

        {/* ================= Status ================= */}
        <div className={[
          "rounded-xl border px-4 py-3 mb-6",
          configured
            ? "border-green-200 bg-green-50 dark:border-green-900/30 dark:bg-green-900/20"
            : "border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/50",
        ].join(" ")}>
          <p className="font-medium text-slate-900 dark:text-white">
            {configured ? "Configured" : "Not configured"}
          </p>

          <p className="text-sm text-slate-500 dark:text-slate-400">
            {configured
              ? `${data.provider} — Key ending in ${
                  data.maskedSuffix ?? "••••"
                }`
              : "Server-side AI configuration will be used for your requests."}
          </p>
        </div>

        {/* ================= Free Task Quota ================= */}
        {!hasUserKey && (
          <div className="rounded-xl border px-4 py-3 mb-6">
            <div className="flex items-start gap-3">
              <Clock
                className="h-5 w-5 text-amber-500 dark:text-amber-400 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  Free AI Task Limit
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {!canUseFreeTask
                    ? "Aaj ki free AI task limit khatam ho gayi hai. Subscription options dekhein ya apni API key jodein."
                    : `Aaj ${freeTasksRemaining} free AI task baki hai.`}
                </p>
              </div>
            </div>
            <Link to="/subscription" className="mt-4 inline-block text-sm font-medium underline">
              View subscription options
            </Link>
          </div>
        )}

        {/* ================= Inline error ================= */}
        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700 dark:border-red-900/30 dark:bg-red-900/20 dark:text-red-300"
          >
            <AlertCircle className="mr-2 h-4 w-4" aria-hidden="true" />
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="ml-2 inline text-red-700 dark:text-red-400 hover:underline"
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ================= Form ================= */}
        <form onSubmit={onSave} className="space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="ai-provider"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300"
            >
              AI Provider
            </label>
            <select
              id="ai-provider"
              {...register("provider")}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-cyan-500 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              aria-describedby="provider-hint"
            >
              {PROVIDERS.map((provider) => (
                <option key={provider.value} value={provider.value}>
                  {provider.label}
                </option>
              ))}
            </select>
            <p id="provider-hint" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Sirf supported providers available hain.
            </p>
            {errors.provider && (
              <p className="mt-1 text-sm text-red-500">
                {errors.provider.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="ai-api-key"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-300"
            >
              API Key
            </label>
            <div className="relative">
              <input
                id="ai-api-key"
                type={showKey ? "text" : "password"}
                {...register("apiKey")}
                className="w-full rounded-xl border border-slate-300 bg-white pr-14 px-4 py-3 text-slate-900 outline-none transition focus:border-cyan-500 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                aria-label="API key"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                aria-pressed={showKey}
                aria-label={showKey ? "Hide API key" : "Show API key"}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white transition"
              >
                {showKey ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.apiKey && (
              <p className="mt-1 text-sm text-red-500">
                {errors.apiKey.message}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {status === "saving" ? (
                <>
                  <Loader2 size={18} className="animate-spin mr-2" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save size={18} aria-hidden="true" />
                  Save
                </>
              )}
            </Button>

            {configured && (
              <Button
                variant="danger"
                onClick={onRemove}
                disabled={status === "removing"}
                className="w-full sm:w-auto"
              >
                {status === "removing" ? (
                  <>
                    <Loader2 size={18} className="animate-spin mr-2" aria-hidden="true" />
                    Removing...
                  </>
                ) : (
                  <>
                    <Trash2 size={18} aria-hidden="true" />
                    Remove Key
                  </>
                )}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={onTest}
              disabled={isSubmitting || !configured}
              className="w-full sm:w-auto"
            >
              {status === "testing" ? (
                <>
                  <Loader2 size={18} className="animate-spin mr-2" aria-hidden="true" />
                  Testing...
                </>
              ) : (
                <>
                  <CheckCircle size={18} aria-hidden="true" />
                  Test Connection
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
