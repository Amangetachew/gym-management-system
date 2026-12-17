import axios from 'axios';

const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const msg = err?.response?.data?.error || err.message || 'Request failed';
    return Promise.reject(new Error(msg));
  }
);

export default api;

/** Money formatting for display: '1000' -> '1,000.00' */
export function fmt(v) {
  const n = parseFloat(v);
  if (!isFinite(n)) return '0.00';
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function todayStr() {
  const d = new Date(Date.now() + 3 * 3600000); // Addis Ababa business day
  return d.toISOString().slice(0, 10);
}

/** Status badge kind for member/subscription statuses (colour + label, FR 4.1). */
export const STATUS_LABEL = {
  active: 'Active', expiring_soon: 'Expiring soon', frozen: 'Frozen', expired: 'Expired',
  none: 'No membership', scheduled: 'Scheduled', cancelled: 'Cancelled',
};

export function downloadCsv(url, params) {
  const qs = new URLSearchParams({ ...params, format: 'csv' }).toString();
  window.open(`/api${url}?${qs}`, '_blank');
}
