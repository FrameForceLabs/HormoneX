import { CreditCard, FileSpreadsheet, Landmark, Smartphone, Wallet } from 'lucide-react';
import type { Channel } from '../../lib/types';

export const CHANNEL_LABEL: Record<Channel, string> = {
  apple_pay: 'Apple Pay',
  liga: 'LIGA Bank',
  paypal: 'PayPal',
  revolut: 'Revolut',
  csv: 'CSV-Import'
};

const ICONS = {
  apple_pay: Smartphone,
  liga: Landmark,
  paypal: Wallet,
  revolut: CreditCard,
  csv: FileSpreadsheet
} as const;

/** Kleines Symbol für die Quelle einer Zahlung */
export function ChannelIcon({ channel, size = 12, className = '' }: { channel: Channel; size?: number; className?: string }) {
  const Icon = ICONS[channel];
  return <Icon size={size} strokeWidth={2.2} className={className} aria-hidden="true" />;
}

export function ChannelBadge({ channel }: { channel: Channel }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-muted">
      <ChannelIcon channel={channel} />
      {CHANNEL_LABEL[channel]}
    </span>
  );
}
