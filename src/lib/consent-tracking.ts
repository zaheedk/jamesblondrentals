import { applySignals, canTrack, onConsentChange } from "./consent";

const w = () => window as any;
function script(id: string, src: string) {
  if (document.getElementById(id)) return;
  const tag = document.createElement("script");
  tag.id = id; tag.async = true; tag.src = src;
  document.head.appendChild(tag);
}
let generation = 0;
let googleStarted = false;
let metaStarted = false;
let clarityStarted = false;
let orangeStarted = false;

/** Every non-Google vendor is held until its own purpose permits tracking. */
export async function syncConsentTracking() {
  const current = ++generation;
  const [analytics, advertising] = await Promise.all([canTrack("analytics"), canTrack("advertising")]);
  if (current !== generation) return;
  // The same-origin lookup also protects visitors whose country is unknown.
  applySignals("analytics", analytics ? "granted" : "denied");
  applySignals("advertising", advertising ? "granted" : "denied");
  // Google tags obey the regional Consent Mode defaults, including cookieless measurement.
  if (!googleStarted) {
    googleStarted = true;
    script("jb-google-tag", "https://www.googletagmanager.com/gtag/js?id=G-504DCLJNP1");
    w().gtag?.("js", new Date());
    w().gtag?.("config", "G-504DCLJNP1");
    w().gtag?.("config", "AW-11070147455");
  }
  // Only load the general container when both purposes allow its mixed tags.
  if (analytics && advertising && !document.getElementById("jb-tag-manager")) {
    w().dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    script("jb-tag-manager", "https://www.googletagmanager.com/gtm.js?id=GTM-W79QXTK");
  }
  if (analytics && !clarityStarted) {
    clarityStarted = true;
    w().clarity = w().clarity || function (...args: unknown[]) { (w().clarity.q = w().clarity.q || []).push(args); };
    script("jb-clarity", "https://www.clarity.ms/tag/tyzaymgmg4");
  }
  if (clarityStarted) w().clarity?.("consentv2", {
    analytics_Storage: analytics ? "granted" : "denied",
    ad_Storage: advertising ? "granted" : "denied",
  });
  if (analytics && !orangeStarted) {
    orangeStarted = true;
    w().LOQ = w().LOQ || [];
    script("jb-lucky-orange", "https://tools.luckyorange.com/core/lo.js?site-id=8582da9b");
  }
  if (orangeStarted) {
    w().LOQ = w().LOQ || [];
    w().LOQ.push(["ready", (lo: any) => {
      // Re-read the choice if vendor startup finishes after a withdrawal.
      void canTrack("analytics").then(allowed => lo.privacy?.setConsentStatus(allowed));
    }]);
    w().LO?.privacy?.setConsentStatus(analytics);
  }
  if (advertising && !metaStarted) {
    metaStarted = true;
    const fbq: any = function (...args: unknown[]) {
      fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args);
    };
    fbq.queue = []; fbq.loaded = true; fbq.version = "2.0";
    w().fbq = w().fbq || fbq; w()._fbq = w()._fbq || w().fbq;
    script("jb-meta-pixel", "https://connect.facebook.net/en_US/fbevents.js");
    w().fbq("consent", "grant");
    w().fbq("init", "1268758624224312");
    w().fbq("init", "553552300551753");
    w().fbq("track", "PageView");
  } else if (metaStarted) w().fbq?.("consent", advertising ? "grant" : "revoke");
}

export function startConsentTracking() {
  void syncConsentTracking();
  return onConsentChange(() => { void syncConsentTracking(); });
}
