import { Button } from './ui';
import { MessageCircle } from 'lucide-react';
import { fillTemplate, getSender, type TemplateVars } from '../lib/whatsapp';

/** WhatsApp buttons — wa.me prefilled, message text settings templates se */
export function WhatsAppButtons({
  shopPhone, templates, vars,
}: {
  shopPhone: string;
  templates: Record<string, string>;
  vars: TemplateVars;
}) {
  const send = async (key: string) => {
    const msg = fillTemplate(templates[key] || '', vars);
    try {
      await getSender().send(shopPhone, msg);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not open WhatsApp');
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      <Button size="sm" variant="secondary" onClick={() => send('wa_template_receipt')}><MessageCircle size={14} className="inline" /> Receipt</Button>
      <Button size="sm" variant="secondary" onClick={() => send('wa_template_status')}><MessageCircle size={14} className="inline" /> Status update</Button>
      <Button size="sm" variant="secondary" onClick={() => send('wa_template_ready')}><MessageCircle size={14} className="inline" /> Phone ready</Button>
      <Button size="sm" variant="secondary" onClick={() => send('wa_template_invoice')}><MessageCircle size={14} className="inline" /> Bill (invoice)</Button>
    </div>
  );
}
