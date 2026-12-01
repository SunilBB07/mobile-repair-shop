// WhatsApp integration — currently a wa.me (free) sender; the Cloud API sender structure is ready

export interface WhatsappSender {
  send(phone: string, message: string): Promise<{ ok: boolean; via: 'wame' | 'cloud_api'; detail?: string }>;
}

/** wa.me link sender — free, no server. Opens WhatsApp with prefilled text. */
export class WaMeSender implements WhatsappSender {
  async send(phone: string, message: string): Promise<{ ok: boolean; via: 'wame' | 'cloud_api'; detail?: string }> {
    const num = phone.replace(/[^\d]/g, '');
    const url = `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    return { ok: true, via: 'wame' };
  }
}

/**
 * WhatsApp Cloud API sender — structure is ready, to be enabled in Phase 6.
 * Needed: phone number id + access token (env vars), then POST https://graph.facebook.com/v21.0/<id>/messages
 */
export class CloudApiSender implements WhatsappSender {
  constructor(private phoneNumberId: string, private token: string) {}

  async send(phone: string, message: string): Promise<{ ok: boolean; via: 'wame' | 'cloud_api'; detail?: string }> {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: phone.replace(/[^\d]/g, ''),
            type: 'text',
            text: { body: message },
          }),
        },
      );
      if (!res.ok) {
        const t = await res.text().catch(() => '');
        return { ok: false, via: 'cloud_api', detail: t };
      }
      return { ok: true, via: 'cloud_api' };
    } catch (e) {
      return { ok: false, via: 'cloud_api', detail: String(e) };
    }
  }
}

/** Active sender — Phase 1 mein wa.me; Cloud API aage enable hogi */
export function getSender(): WhatsappSender {
  // const cloud = new CloudApiSender(import.meta.env.VITE_WA_PHONE_ID, import.meta.env.VITE_WA_TOKEN);
  // if (cloud.phoneNumberId) return cloud;
  return new WaMeSender();
}

export interface TemplateVars {
  name?: string; job_no?: string; status?: string; model?: string;
  expected?: string; total?: string; advance?: string; bill_no?: string;
  shop?: string; track_link?: string;
}

/** Template fill: "{name}" style variables */
export function fillTemplate(tpl: string, vars: TemplateVars): string {
  return (tpl || '').replace(/\{(\w+)\}/g, (_, k: string) => (vars as Record<string, string | undefined>)[k] ?? `{${k}}`);
}
