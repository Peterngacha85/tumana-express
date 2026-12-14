const date = new Intl.DateTimeFormat('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-KE', { hour: 'numeric', minute: '2-digit' });
const number = new Intl.NumberFormat('en-KE');

export const formatDate = (iso: string) => date.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatMoney = (kes: number) => `KES ${number.format(kes)}`;
export const formatKm = (km: number) => `${km.toFixed(1)} km`;
