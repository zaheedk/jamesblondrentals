import { createElement, useEffect, useRef } from 'react';
import 'altcha';
import type { AltchaWidgetElement } from 'altcha';
import { supabase } from '@/integrations/supabase/client';

export function EnquiryCaptcha({ enquiryType, requestId, details, onChange }: {
  enquiryType: 'contact' | 'winz' | 'interest'; requestId: string;
  details: Record<string, string>; onChange: (value: string) => void;
}) {
  const widget = useRef<AltchaWidgetElement | null>(null);
  const current = useRef({ enquiryType, requestId, details, onChange });
  current.current = { enquiryType, requestId, details, onChange };
  const detailsKey = JSON.stringify(details);
  useEffect(() => {
    const element = widget.current;
    if (!element) return;
    let disposed = false;
    const change = (event: Event) => {
      const detail = (event as CustomEvent<{ state: string; payload?: string }>).detail;
      current.current.onChange(detail.state === 'verified' ? detail.payload ?? '' : '');
    };
    element.addEventListener('statechange', change);
    void customElements.whenDefined('altcha-widget').then(() => {
      if (disposed) return;
      void element.configure({ challenge: 'enquiry-challenge', workers: 2, fetch: async () => {
        const { enquiryType, requestId, details } = current.current;
        const { data, error } = await supabase.functions.invoke('contact-captcha', { body: { enquiryType, requestId, details } });
        if (error) throw new Error('Check your details and try the security check again.');
        return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
      } });
    });
    return () => { disposed = true; element.removeEventListener('statechange', change); };
  }, []);
  useEffect(() => {
    current.current.onChange('');
    widget.current?.reset?.();
  }, [detailsKey, requestId]);
  return <div className="max-w-full" aria-label="Enquiry security check">
    {createElement('altcha-widget', { ref: widget, name: 'captcha', 'aria-label': 'Security check', style: { maxWidth: '100%' } })}
  </div>;
}