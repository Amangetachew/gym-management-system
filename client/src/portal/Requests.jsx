import React, { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Alert } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const STATUS_STYLE = {
  pending:   { bg: '#fff3cd', color: '#7a5c00' },
  approved:  { bg: '#e8f5e9', color: '#2e7d32' },
  rejected:  { bg: '#fdecea', color: '#c62828' },
  completed: { bg: '#e3f2fd', color: '#1565c0' },
  cancelled: { bg: '#f0f0f0', color: '#666' },
};

const TYPE_LABEL = {
  renewal: 'Renewal', freeze: 'Freeze', package: 'Package',
  session: 'Session', cancel_session: 'Cancel session',
  reschedule_session: 'Reschedule', other: 'Other',
};

export default function PortalRequests() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [creating, setCreating] = useState(false);

  const load = () => {
    setLoading(true);
    api.get('/me/requests')
      .then((r) => { setRequests(r.data.requests || []); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const pending = requests.filter((r) => r.status === 'pending').length;

  const columns = [
    { title: 'Date',  dataIndex: 'createdAt', key: 'date', render: fmtDateTime, width: 155 },
    {
      title: 'Type', dataIndex: 'type', key: 'type',
      render: (t) => <span className="stat-cell-tag">{TYPE_LABEL[t] || t}</span>,
    },
    { title: 'Note', dataIndex: 'note', key: 'note', render: (n) => n || '—', ellipsis: true },
    {
      title: 'Status', dataIndex: 'status', key: 'status',
      render: (s) => {
        const st = STATUS_STYLE[s] || STATUS_STYLE.cancelled;
        return <span className="pill" style={{ background: st.bg, color: st.color }}>{s}</span>;
      },
    },
    { title: 'Response', dataIndex: 'responseNote', key: 'resp', render: (r) => r || '—', ellipsis: true },
  ];

  return (
    <div>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="page-date-label" style={{ marginBottom: 4 }}>Self-service</div>
          <h1 className="page-main-title" style={{ margin: 0 }}>
            MY REQUESTS
            {pending > 0 && (
              <span style={{ marginLeft: 12, fontSize: '0.9rem', fontWeight: 400, color: 'var(--muted)' }}>
                {pending} pending
              </span>
            )}
          </h1>
        </div>
        <button
          onClick={() => setCreating(true)}
          style={{ background: '#c9a84c', border: 'none', color: '#1c1c16', borderRadius: 8, padding: '10px 20px', fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer' }}
        >
          + New request
        </button>
      </div>

      <ErrorBox error={error} />

      <div className="dash-card">
        <Table
          dataSource={requests}
          columns={columns}
          rowKey="_id"
          size="small"
          loading={loading}
          pagination={{ pageSize: 15 }}
          locale={{ emptyText: 'No requests yet. Use "+ New request" to contact the gym.' }}
        />
      </div>

      {creating && (
        <CreateRequestModal onClose={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} />
      )}
    </div>
  );
}

function CreateRequestModal({ onClose, onDone }) {
  const [form]       = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [done, setDone]       = useState(false);
  const type = Form.useWatch('type', form);

  const submit = async (v) => {
    setLoading(true); setError('');
    try { await api.post('/me/requests', { type: v.type, note: v.note, payload: {} }); setDone(true); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (done) return (
    <Modal title="Request submitted" open onCancel={onDone} footer={<Button type="primary" onClick={onDone}>Close</Button>}>
      <Alert type="success" message="Your request has been submitted. The gym staff will review it and get back to you." showIcon />
    </Modal>
  );

  return (
    <Modal title="New request" open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit} initialValues={{ type: 'renewal' }}>
        <Form.Item label="Request type" name="type" rules={[{ required: true }]}>
          <Select>
            <Select.Option value="renewal">Membership renewal</Select.Option>
            <Select.Option value="freeze">Membership freeze</Select.Option>
            <Select.Option value="session">Book a session</Select.Option>
            <Select.Option value="cancel_session">Cancel a session</Select.Option>
            <Select.Option value="reschedule_session">Reschedule a session</Select.Option>
            <Select.Option value="other">Other</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="Note" name="note" rules={[{ required: true, message: 'Please describe your request' }]}>
          <Input.TextArea rows={4} placeholder={
            type === 'renewal' ? 'Which plan? Any questions?' :
            type === 'freeze'  ? 'When and for how long?' :
            type === 'session' ? 'Preferred date and time?' :
            'Please describe your request…'
          } />
        </Form.Item>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button type="primary" htmlType="submit" loading={loading}>Submit</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </Form>
    </Modal>
  );
}
