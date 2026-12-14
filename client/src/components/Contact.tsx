import { MessageCircle, Phone } from 'lucide-react';
import { whatsAppUrl } from '../lib/orders';

export function Contact({ phone }: { phone: string }) {
  return (
    <div className="contact">
      <a className="button secondary" href={`tel:${phone}`}>
        <Phone size={18} aria-hidden /> Call
      </a>
      <a className="button secondary" href={whatsAppUrl(phone)} target="_blank" rel="noreferrer">
        <MessageCircle size={18} aria-hidden /> WhatsApp
      </a>
    </div>
  );
}
