# AI provider options

Settings supports OpenAI, Google Gemini, OpenRouter, Groq, Mistral, DeepSeek, xAI, Cerebras, Fireworks AI and SambaNova. Select a provider, save its API key and use Test Connection. The connection check does not generate a completion, so model access is confirmed only when a feature runs.

The seven additional providers use the server's fixed chat-completion endpoints and default models in `server/src/lib/ai/providers/provider-catalog.ts`. To change a default, set the corresponding server environment variable `GROQ_MODEL`, `MISTRAL_MODEL`, `DEEPSEEK_MODEL`, `XAI_MODEL`, `CEREBRAS_MODEL`, `FIREWORKS_MODEL` or `SAMBANOVA_MODEL`. Choose a model available to the account that supports JSON output.

Only one provider is selected per user at a time. Existing settings remain compatible. User-funded requests remain subject to the application's plan limits. Provider availability and billing depend on the user's account.

The resume templates now use an explicit dark text color on white paper in both themes. Editing the form clears the previous AI preview so it reflects the current data.
