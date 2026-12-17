import React from 'react';
import { Alert, Tag } from 'antd';
import { STATUS_LABEL } from '../api.js';

const STATUS_COLOR = {
  active: 'success',
  expiring_soon: 'warning',
  frozen: 'processing',
  expired: 'error',
  none: 'default',
  scheduled: 'default',
  cancelled: 'default',
};

export function StatusBadge({ status }) {
  return (
    <Tag color={STATUS_COLOR[status] || 'default'}>
      {STATUS_LABEL[status] || status}
    </Tag>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <Alert type="error" title={error} showIcon style={{ marginBottom: 12 }} />;
}

export function OkBox({ message }) {
  if (!message) return null;
  return <Alert type="success" title={message} showIcon style={{ marginBottom: 12 }} />;
}

/** Kept for compatibility — antd Modal is used directly in pages */
export function Modal({ title, children, onClose, wide }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,25,35,0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 14px', overflowY: 'auto', zIndex: 1000 }}
      onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 10, width: '100%', maxWidth: wide ? 640 : 520, padding: 24 }}
        onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 16 }}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Avatar({ src, name, size = 'normal' }) {
  const dim = size === 'lg' ? 84 : 44;
  const radius = size === 'lg' ? 10 : '50%';
  if (src) return <img style={{ width: dim, height: dim, borderRadius: radius, objectFit: 'cover' }} src={src} alt={name || 'member'} />;
  return (
    <span style={{ width: dim, height: dim, borderRadius: radius, background: '#e6f2ef', color: '#0f6b5c', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size === 'lg' ? '1.6rem' : '1rem' }}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}
