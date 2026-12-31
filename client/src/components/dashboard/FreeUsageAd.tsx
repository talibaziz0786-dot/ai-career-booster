import { useEffect, useState } from "react";
import { getMyAIProviderSettings } from "../../api/ai-provider.api";
import { getSubscription } from "../../api/subscription.api";

interface TCData {
  eventStatus?: string;
  gdprApplies?: boolean;
  purpose?: { consents?: Record<number, boolean> };
  vendor?: { consents?: Record<number, boolean> };
}
declare global {
  interface Window {
    __tcfapi?: (command: string, version: number, callback: (data: TCData, success: boolean) => void, parameter?: number) => void;
    adsbygoogle?: unknown[];
  }
}
const publisher = import.meta.env.VITE_ADSENSE_CLIENT as string | undefined;
const slot = import.meta.env.VITE_ADSENSE_SLOT as string | undefined;

export default function FreeUsageAd() {
  const [eligible, setEligible] = useState(false);
  const [consent, setConsent] = useState(false);
  useEffect(() => {
    if (!publisher || !/^ca-pub-\d+$/.test(publisher) || !slot || !/^\d+$/.test(slot)) return;
    let active = true;
    void Promise.all([getMyAIProviderSettings(), getSubscription()]).then(([settings, response]) => {
      const sub = response.subscription;
      const paid = sub.status === "active" && (sub.plan === "pro-monthly" || sub.plan === "pro-yearly")
        && !!sub.expiresAt && new Date(sub.expiresAt) > new Date();
      if (active) setEligible(!settings.data.configured && !paid);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!eligible) return;
    let listener: number | undefined;
    const timer = window.setInterval(() => {
      if (!window.__tcfapi) return;
      window.clearInterval(timer);
      window.__tcfapi("addEventListener", 2, (data, success) => {
        listener = (data as TCData & { listenerId?: number }).listenerId;
        if (success && (data.eventStatus === "tcloaded" || data.eventStatus === "useractioncomplete")) {
          setConsent(data.gdprApplies === false ||
            (data.vendor?.consents?.[755] === true && data.purpose?.consents?.[1] === true
              && data.purpose?.consents?.[3] === true && data.purpose?.consents?.[4] === true));
        }
      });
    }, 500);
    return () => {
      window.clearInterval(timer);
      if (listener !== undefined) window.__tcfapi?.("removeEventListener", 2, () => {}, listener);
    };
  }, [eligible]);
  useEffect(() => {
    if (!eligible || !consent || !publisher) return;
    const id = "careerboost-adsense";
    if (!document.getElementById(id)) {
      const script = document.createElement("script");
      script.id = id; script.async = true; script.crossOrigin = "anonymous";
      script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(publisher);
      document.head.appendChild(script);
    }
    try { (window.adsbygoogle ??= []).push({}); } catch { /* Ad blocker or unavailable inventory. */ }
  }, [eligible, consent]);
  if (!eligible || !consent) return null;
  return <section aria-label="Advertisement" className="rounded-xl border p-4">
    <p className="mb-2 text-xs text-slate-500">Advertisement</p>
    <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={publisher}
      data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
  </section>;
}
