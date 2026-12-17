import React, { useEffect, useState } from 'react';
import { Button, Badge, Card, Space, Typography, Tag, Spin } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

const TYPE_COLOR = {
  expiring_soon: 'warning',
  expired: 'error',
  daily_summary: 'processing',
  payment_voided: 'error',
  message_new: 'gold',
  request_new: 'blue',
  request_handled: 'green',
  session_cancelled: 'orange',
};

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);

  const load = async () => {
    try {
      const r = await api.get('/notifications');
      setItems(r.data.notifications || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const markOne = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => n._id === id ? { ...n, read: true } : n));
    } catch { /* ignore */ }
  };

  const markAll = async () => {
    setMarking(true);
    try {
      await api.post('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (e) { setError(e.message); }
    finally { setMarking(false); }
  };

  const unread = items.filter((n) => !n.read).length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12 }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>
          Notifications {unread > 0 && <Badge count={unread} style={{ marginLeft: 8 }} />}
        </Title>
        {unread > 0 && (
          <Button icon={<CheckOutlined />} onClick={markAll} loading={marking}>Mark all as read</Button>
        )}
      </div>

      <ErrorBox error={error} />

      <Card>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
        ) : items.length === 0 ? (
          <Text type="secondary">No notifications yet.</Text>
        ) : (
          <div>
            {items.map((n) => (
              <div
                key={n._id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 0',
                  paddingLeft: n.read ? 0 : 12,
                  borderBottom: '1px solid var(--border)',
                  borderLeft: n.read ? 'none' : '4px solid #d4ad4a',
                  opacity: n.read ? 0.6 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1 }}>
                  <BellOutlined style={{ fontSize: 18, color: n.read ? '#bbb' : '#d4ad4a', marginTop: 4 }} />
                  <div>
                    <Space wrap size={6}>
                      <strong>{n.title}</strong>
                      {n.type && <Tag color={TYPE_COLOR[n.type] || 'default'}>{n.type}</Tag>}
                      {!n.read && <Badge status="processing" />}
                    </Space>
                    <div style={{ marginTop: 2 }}>{n.body}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>{fmtDateTime(n.createdAt)}</Text>
                  </div>
                </div>
                {!n.read && (
                  <Button size="small" icon={<CheckOutlined />} onClick={() => markOne(n._id)}>Read</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
