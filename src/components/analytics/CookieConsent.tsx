import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Dialog, DialogPortal, DialogOverlay, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { canTrack, needsAnswer, onConsentChange, readChoice, saveChoices } from "@/lib/consent";
import { settingsChoices } from "@/lib/consent-settings";
import { startConsentTracking } from "@/lib/consent-tracking";

export default function CookieConsent() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [required, setRequired] = useState(false);
  const initialChoices = useRef({ analytics: false, advertising: false });
  const manuallyOpened = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const policy = pathname === "/privacy";
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
  useEffect(() => {
    let active = true;
    const refresh = () => { void needsAnswer(["analytics", "advertising"]).then(required => { if (active) { setRequired(required); if (!manuallyOpened.current) setOpen(required); } }); };
    refresh();
    const stop = onConsentChange(refresh);
    const stopTracking = startConsentTracking();
    return () => { active = false; stop(); stopTracking(); };
  }, []);
  useEffect(() => {
    const site = document.getElementById("consent-site");
    if (!open || policy || !site) return;
    site.inert = true;
    return () => { site.inert = false; };
  }, [open, policy]);
  useEffect(() => {
    const site = document.getElementById("consent-site");
    if (!open || !policy || !site || !panel.current) return;
    const resize = () => { site.style.paddingBottom = `${panel.current?.getBoundingClientRect().height ?? 0}px`; };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(panel.current);
    return () => { observer.disconnect(); site.style.paddingBottom = ""; };
  }, [open, policy, settings]);
  async function showSettings() {
    const requiredNow = await needsAnswer(["analytics", "advertising"]);
    const [analyticsNow, advertisingNow] = requiredNow
      ? [readChoice("analytics") === "granted", readChoice("advertising") === "granted"]
      : await Promise.all([canTrack("analytics"), canTrack("advertising")]);
    setRequired(requiredNow);
    initialChoices.current = { analytics: analyticsNow, advertising: advertisingNow };
    setAnalytics(analyticsNow);
    setAdvertising(advertisingNow);
    manuallyOpened.current = true;
    setSettings(true); setOpen(true);
  }
  function closeSettings() {
    if (required) return;
    manuallyOpened.current = false;
    setOpen(false); setSettings(false);
  }
  function choose(accept: boolean) {
    manuallyOpened.current = false;
    saveChoices({ analytics: accept ? "granted" : "denied", advertising: accept ? "granted" : "denied" });
    setOpen(false); setSettings(false);
  }
  const contents = <>
    <div className="space-y-3">
      <h2 id="cookie-title" className="text-xl font-semibold">{settings ? "Cookie settings" : "Your privacy choices"}</h2>
      <p id="cookie-description" className="text-sm leading-relaxed text-muted-foreground">
        We use cookies to measure visits, searches and bookings, and to measure and personalise advertising.
        This helps us improve the site and measure our advertising.
      </p>
      <p className="text-sm font-medium">You can reject optional tracking and still search, book and pay as usual.</p>
      <Link to="/privacy" reloadDocument className="inline-block text-sm underline underline-offset-4">Privacy Policy</Link>
    </div>
    {settings && <div className="space-y-4 border-y py-4">
      <div className="flex items-center justify-between gap-4"><div><p className="font-medium">Necessary</p><p className="text-sm text-muted-foreground">Required for the website and booking process.</p></div><span className="text-sm font-medium whitespace-nowrap">Always on</span></div>
      <div className="flex items-center justify-between gap-4"><label htmlFor="cookie-analytics"><span className="block font-medium">Analytics</span><span className="block text-sm text-muted-foreground">Provided by Lovable, Google Analytics, Microsoft Clarity and Lucky Orange.</span></label><Switch id="cookie-analytics" checked={!gpc && analytics} onCheckedChange={setAnalytics} disabled={gpc} /></div>
      <div className="flex items-center justify-between gap-4"><label htmlFor="cookie-advertising"><span className="block font-medium">Advertising</span><span className="block text-sm text-muted-foreground">Provided by Google Ads and Meta.</span></label><Switch id="cookie-advertising" checked={!gpc && advertising} onCheckedChange={setAdvertising} disabled={gpc} /></div>
      <p className="text-xs text-muted-foreground">We count visits without identifying you. Some limited measurement may continue when optional cookies are declined.</p>
      {gpc && <p className="text-sm">Your browser’s privacy signal applies. Optional tracking choices are off.</p>}
    </div>}
    <div className="grid grid-cols-2 gap-3">
      <Button variant="outline" onClick={() => choose(false)}>Reject all</Button>
      <Button variant="outline" onClick={() => choose(true)} disabled={gpc}>Accept all</Button>
    </div>
    {settings ? <Button onClick={() => {
      manuallyOpened.current = false;
      saveChoices(settingsChoices(required, initialChoices.current, { analytics, advertising }));
      setOpen(false); setSettings(false);
    }}>Save choices</Button> : <Button variant="ghost" onClick={showSettings}>Cookie settings</Button>}
    {!required && settings && <Button variant="ghost" onClick={closeSettings}>Cancel</Button>}
  </>;
  return <>
    {!open && <button type="button" onClick={showSettings} className="fixed bottom-2 left-2 z-40 rounded-md border bg-background px-3 py-2 text-xs text-foreground shadow-sm">Cookie settings</button>}
    {open && policy ? <div ref={panel} className="fixed inset-x-0 bottom-0 z-[100] max-h-[65vh] overflow-y-auto border-t bg-background p-5 text-foreground shadow-lg"><div className="mx-auto grid max-w-xl gap-4">{contents}</div></div> :
      <Dialog open={open} onOpenChange={next => { if (!next) closeSettings(); }}>
        <DialogPortal>
          <DialogOverlay className="z-[100] bg-black/50" />
          <DialogPrimitive.Content aria-modal="true" aria-labelledby="cookie-title" aria-describedby="cookie-description" onEscapeKeyDown={event => { if (required) event.preventDefault(); }} onPointerDownOutside={event => { if (required) event.preventDefault(); }} onInteractOutside={event => { if (required) event.preventDefault(); }} className="fixed left-1/2 top-1/2 z-[101] grid max-h-[90vh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-xl border bg-background p-6 text-foreground shadow-xl">
            <DialogTitle className="sr-only">Privacy choices</DialogTitle><DialogDescription className="sr-only">Choose whether to allow optional analytics and advertising.</DialogDescription>
            {contents}
          </DialogPrimitive.Content>
        </DialogPortal>
      </Dialog>}
  </>;
}
