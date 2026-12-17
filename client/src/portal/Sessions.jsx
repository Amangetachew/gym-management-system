import React, { useEffect, useState } from 'react';
import { Card, Table, Tag, Button, Modal, Form, Input, Typography, Alert, Space, Tabs } from 'antd';
import api, { fmtDate, fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

const STATUS_COLOR = {
  scheduled: 'blue', confirmed: 'cyan', completed: 'green',
  cancelled: 'default', no_show: 'orange',
};

const TYPE_COLOR = { personal: 'purple', group: 'green', assessment: 'gold', blocked: 'default' };

export default function PortalSessions() {
  const [upcoming, setUpcoming] = useState([]);
  const [past, setPast] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cancelModal, setCancelModal] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const now = new Date();
      const [upRes, pastRes] = await Promise.all([
        api.get('/me/sessions', { params: { from: now.toISOString().slice(0, 10), status: undefined } }),
        api.get('/me/sessions', { params: { to: now.toISOString().slice(0, 10) } }),
      ]);
      setUpcoming(upRes.data.sessions.filter((s) => !['completed','cancelled','no_show'].includes(s.status)));
      setPast(pastRes.data.sessions.filter((s) => ['completed','cancelled','no_show'].includes(s.status)));
      setError('');
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const confirm = async (id) => {
    try { await api.post(`/me/sessions/${id}/confirm`); load(); }
    catch (e) { setError(e.message); }
  };

  const upcomingCols = [
    { title: 'Date & Time', dataIndex: 'startAt', key: 'dt', render: fmtDateTime },
    { title: 'Type', dataIndex: 'type', key: 'type', render: (t) => <Tag color={TYPE_COLOR[t]}>{t}</Tag> },
    { title: 'Trainer', key: 'trainer', render: (_, s) => s.trainerId?.name || '—' },
    { title: 'Location', dataIndex: 'location', key: 'loc', render: (l) => l || '—' },
    {
      title: 'Status', dataIndex: 'status', key: 'status',
      render: (s) => <Tag color={STATUS_COLOR[s]}>{s}</Tag>,
    },
    {
      title: '', key: 'actions',
      render: (_, s) => (
        <Space size={4}>
          {s.status === 'scheduled' && (
            <Button size="small" type="primary" onClick={() => confirm(s._id)}>Confirm</Button>
          )}
          {['scheduled','confirmed'].includes(s.status) && (
            <Button size="small" danger onClick={() => setCancelModal(s)}>Cancel</Button>
          )}
        </Space>
      ),
    },
  ];

  const pastCols = [
    { title: 'Date & Time', dataIndex: 'startAt', key: 'dt', render: fmtDateTime },
    { title: 'Type', dataIndex: 'type', key: 'type', render: (t) => <Tag color={TYPE_COLOR[t]}>{t}</Tag> },
    { title: 'Trainer', key: 'trainer', render: (_, s) => s.trainerId?.name || '—' },
    { title: 'Status', dataIndex: 'status', key: 'status', render: (s) => <Tag color={STATUS_COLOR[s]}>{s}</Tag> },
    { title: 'Notes', dataIndex: 'notes', key: 'notes', render: (n) => n || '—' },
  ];

  const tabItems = [
    {
      key: 'upcoming',
      label: `Upcoming (${upcoming.length})`,
      children: (
        <Table
          dataSource={upcoming}
          columns={upcomingCols}
          rowKey="_id"
          size="small"
          loading={loading}
          pagination={false}
          locale={{ emptyText: 'No upcoming sessions.' }}
        />
      ),
    },
    {
      key: 'past',
      label: `Past (${past.length})`,
      children: (
        <Table
          dataSource={past}
          columns={pastCols}
          rowKey="_id"
          size="small"
          loading={loading}
          pagination={{ pageSize: 15 }}
          locale={{ emptyText: 'No past sessions.' }}
        />
      ),
    },
  ];

  return (
    <div>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Training</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY SESSIONS</h1>
      <ErrorBox error={error} />
      <Card>
        <Tabs items={tabItems} />
      </Card>

      {cancelModal && (
        <CancelModal
          session={cancelModal}
          onClose={() => setCancelModal(null)}
          onDone={() => { setCancelModal(null); load(); }}
        />
      )}
    </div>
  );
}

function CancelModal({ session, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      const r = await api.post(`/me/sessions/${session._id}/cancel`, { reason: v.reason });
      setResult(r.data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (result) {
    return (
      <Modal title="Session cancelled" open onCancel={onDone}
        footer={<Button type="primary" onClick={onDone}>Close</Button>}>
        <Alert
          type={result.isLateCancel ? 'warning' : 'success'}
          title={result.isLateCancel
            ? 'Late cancellation — your session credit has been used.'
            : 'Session cancelled. Your credit has been returned.'}
          showIcon
        />
      </Modal>
    );
  }

  const hoursLeft = Math.max(0, (new Date(session.startAt) - Date.now()) / 3600000).toFixed(1);

  return (
    <Modal title="Cancel session" open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      {hoursLeft < 12 && (
        <Alert
          type="warning"
          title={`Only ${hoursLeft}h until this session. Late cancellations use a credit.`}
          showIcon style={{ marginBottom: 12 }}
        />
      )}
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Reason for cancellation" name="reason" rules={[{ required: true, message: 'Required' }]}>
          <Input.TextArea rows={3} placeholder="Please explain why you need to cancel…" />
        </Form.Item>
        <Space>
          <Button danger htmlType="submit" loading={loading}>Cancel session</Button>
          <Button onClick={onClose}>Keep it</Button>
        </Space>
      </Form>
    </Modal>
  );
}
