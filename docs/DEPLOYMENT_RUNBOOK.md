# CareerBoost AI deployment

## Status

The repository is prepared for a staging deployment. No cloud deployment, live payment or ad impression has been performed. See AI_DEPLOYMENT_VERIFICATION.md for checks and remaining blockers.

## Render backend

1. Connect the repository to Render and select the root render.yaml Blueprint. Automatic deploys are disabled in the Blueprint. Review the service plan and costs before creating it.
2. Set MONGODB_URI to a dedicated production database with TLS and restricted network access. Ensure the unique indexes for subscriptions, user AI settings and payment orders are present.
3. Set JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and AI_USER_SETTINGS_ENCRYPTION_SECRET to strong independent secrets. The encryption secret must be at least 32 characters. Preserve the existing encryption secret when migrating encrypted records. Changing it makes existing keys unreadable without a migration.
4. Set CORS_ORIGINS to the exact HTTPS frontend origin or comma-separated approved origins without trailing slashes. Set APP_URL to the frontend origin. AUTH_COOKIE_CROSS_SITE is enabled for separate sites. Browser third-party cookie restrictions can still affect refresh sessions. Prefer same-site custom domains and test login and refresh in supported browsers.
5. Configure platform OPENAI_API_KEY, GEMINI_API_KEY and OPENROUTER_API_KEY as available. Optional OPENAI_MODEL, GEMINI_MODEL, OPENROUTER_MODEL and AI_TIMEOUT_MS control requests. Check provider billing and model access.
6. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET. Configure the Razorpay webhook URL to the backend origin followed by /api/payment/webhook, with payment.captured enabled. Enable payment capture. Start with test-mode credentials and verify checkout, webhook retries and cancellation before live payments. Purchases extend the selected plan by 30 or 365 days and do not automatically renew. Conflicting simultaneous purchases require manual reconciliation.
7. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET for admin template uploads. PDF and DOCX templates are uploaded as public raw assets. Deleting a template record does not delete the Cloudinary asset, which must be removed separately when needed.
8. Trigger a manual deploy. Check /health returns 200. Build and start commands are npm ci --include=dev && npm run build and npm start from server. The build needs TypeScript even when NODE_ENV is production.

## Vercel frontend

1. Import the repository with root directory client and framework Vite. Build with npm run build and publish dist. The existing vercel.json handles SPA routes.
2. Set VITE_API_URL to the HTTPS backend origin without /api. Rebuild after changes.
3. For ads, obtain AdSense approval and create a display ad unit. Set VITE_ADSENSE_CLIENT and VITE_ADSENSE_SLOT to the publisher and unit identifiers. Install and configure a Google-certified TCF consent platform on the frontend using its provided tag. The dashboard ad waits for consent and remains hidden without the configuration. Test consent, withdrawal, ad blocking and eligibility. Ads do not grant tasks or bypass quotas. Users with configured keys or active paid plans do not see this placement.
4. Verify login, refresh, Settings save/test/remove, one platform task per UTC day, user-key requests, paid checkout and navigation on the deployed staging site. Check the browser network panel for CORS and cookie issues.

## Local verification

From the repository root run npm --prefix server ci, npm --prefix server run build, npm --prefix server test, npm --prefix client ci, npm --prefix client run build and npm --prefix client run lint. With a dedicated local MongoDB on port 27017, run node server/tests/mongo-smoke.mjs. The smoke test uses careerboost_test and deletes only its own generated records.

## External references

- [Render Blueprints](https://render.com/docs/blueprint-spec)
- [Vercel Vite](https://vercel.com/docs/frameworks/frontend/vite)
- [Razorpay webhooks](https://razorpay.com/docs/webhooks/)
- [Google consent requirements](https://support.google.com/adsense/answer/13554116?hl=en)
