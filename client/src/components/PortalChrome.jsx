import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Dropdown, Form, Input, Modal, Space } from 'antd';
import { BellOutlined, DownOutlined, KeyOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { useAuth } from '../auth.jsx';
import api from '../api.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function todayUpperLabel() {
  const d = new Date();
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`.toUpperCase();
}

export function capitalize(str) {
  if (!str) return '';
  const clean = String(str).replace(/_/g, ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Outlined gold crown icon + KINGS GYM brand header matching the portal design */
export function BrandLogo({ subtitle = 'Portal' }) {
  return (
    <div className="sidebar-logo">
      <div className="sidebar-logo-icon" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 17l2-9 4.5 4L12 5l2.5 7L19 8l2 9H3z" />
          <path d="M4 20h16" />
        </svg>
      </div>
      <div className="sidebar-logo-text">
        <strong>Kings Gym</strong>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}

/** Crisp 40x40 rounded-square notification bell button */
export function PortalBellButton({ to = '/notifications', count: controlledCount }) {
  const [fetchedCount, setFetchedCount] = useState(0);
  const navigate = useNavigate();
  const isControlled = controlledCount !== undefined;

  useEffect(() => {
    if (isControlled) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await api.get('/notifications/unread-count');
        if (alive) setFetchedCount(r.data.count || 0);
      } catch { /* ignore */ }
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => { alive = false; clearInterval(t); };
  }, [isControlled]);

  const count = isControlled ? controlledCount : fetchedCount;

  return (
    <Badge count={count} size="small" offset={[-3, 3]}>
      <button
        type="button"
        className="portal-bell-btn"
        onClick={() => navigate(to)}
        title="Notifications"
        aria-label="Notifications"
      >
        <BellOutlined />
      </button>
    </Badge>
  );
}

/** Top-right user account pill button with Profile / Change password / Sign out menu */
export function PortalUserButton({ isMember = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [showPwd, setShowPwd] = useState(false);

  const initial = (user?.name || '?')[0].toUpperCase();
  const items = [
    ...(isMember ? [{ key: 'profile', icon: <UserOutlined />, label: 'Profile', onClick: () => navigate('/portal/profile') }] : []),
    { key: 'pwd', icon: <KeyOutlined />, label: 'Change password', onClick: () => setShowPwd(true) },
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Sign out',
      danger: true,
      onClick: async () => { await logout(); navigate('/login'); },
    },
  ];

  return (
    <>
      <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
        <button type="button" className="portal-user-btn" title={user?.name || 'Account'}>
          <Avatar
            size={28}
            style={{ background: '#d4ad4a', color: '#14130f', fontWeight: 800, fontSize: 12, flexShrink: 0 }}
          >
            {initial}
          </Avatar>
          <span className="portal-user-btn-name">{user?.name || 'Account'}</span>
          <DownOutlined style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0 }} />
        </button>
      </Dropdown>
      <ChangePwdModal open={showPwd} onClose={() => setShowPwd(false)} />
    </>
  );
}

function ChangePwdModal({ open, onClose }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const submit = async (values) => {
    setLoading(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      Modal.success({ content: 'Password changed successfully.' });
      form.resetFields();
      onClose();
    } catch (err) {
      form.setFields([{ name: 'currentPassword', errors: [err.message] }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title="Change password" open={open} onCancel={onClose} footer={null} destroyOnHidden>
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Current password" name="currentPassword" rules={[{ required: true }]}>
          <Input.Password />
        </Form.Item>
        <Form.Item
          label="New password (min 8 characters)"
          name="newPassword"
          rules={[{ required: true }, { min: 8, message: 'At least 8 characters' }]}
        >
          <Input.Password />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>Save</Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}
