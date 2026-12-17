import React, { useEffect, useState } from 'react';
import { Table, Tag, Button, Modal, Form, Input, Space, Card, Badge, Typography, Select, Alert } from 'antd';
import { CheckOutlined, CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

const STATUS_COLOR = {
  pending: 'blue', approved: 'green', rejected: 'red',
  completed: 'cyan', cancelled: 'default',
};

const TYPE_LABEL = {
  renewal: 'Renewal', freeze: 'Freeze', package: 'Package',
  session: 'Session', cancel_session: 'Cancel session',
  reschedule_session: 'Reschedule', other: 'Other',
};

export default function RequestsInbox() {
  const [requests, setRequests] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [handling, setHandling] = useState(null); // { request, action: 'approve'|'reject' }

  const load = () => {
    setLoading(true);
    api.get('/reception/requests', { params: { status: statusFilter } })
      .then((r) => { setRequests(r.data.requests || []); setPendingCount(r.data.pendingCount || 0); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [statusFilter]);

  const columns = [
    { title: 'Date', dataIndex: 'createdAt', key: 'date', render: fmtDateTime, width: 155 },
    {
      title: 'Member', key: 'member',
      render: (_, r) => r.memberId ? (
        <div>
          <Text strong>{r.memberId.fullName}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.memberId.memberCode} · {r.memberId.phone}</Text></div>
        </div>
      ) : '—',
    },
    { title: 'Type', dataIndex: 'type', key: 'type', render: (t) => <Tag color="blue">{TYPE_LABEL[t] || t}</Tag> },
    { title: 'Note', dataIndex: 'note', key: 'note', render: (n) => n || '—', ellipsis: true },
    { title: 'Status', dataIndex: 'status', key: 'status', render: (s) => <Tag color={STATUS_COLOR[s]}>{s}</Tag> },
    { title: 'Response', dataIndex: 'responseNote', key: 'resp', render: (r) => r || '—', ellipsis: true },
    {
      title: '', key: 'actions', width: 130,
      render: (_, r) => r.status === 'pending' ? (
        <Space size={4}>
          <Button size="small" type="primary" icon={<CheckOutlined />}
            onClick={() => setHandling({ request: r, action: 'approve' })}>
            Approve
          </Button>
          <Button size="small" danger icon={<CloseOutlined />}
            onClick={() => setHandling({ request: r, action: 'reject' })}>
            Reject
          </Button>
        </Space>
      ) : null,
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>
          Member Requests{' '}
          {pendingCount > 0 && <Badge count={pendingCount} style={{ marginLeft: 6 }} />}
        </Title>
        <Select value={statusFilter} onChange={setStatusFilter} style={{ width: 140 }}>
          <Select.Option value="pending">Pending</Select.Option>
          <Select.Option value="approved">Approved</Select.Option>
          <Select.Option value="rejected">Rejected</Select.Option>
          <Select.Option value="completed">Completed</Select.Option>
        </Select>
        <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
      </div>

      <ErrorBox error={error} />

      <Card>
        <Table
          dataSource={requests}
          columns={columns}
          rowKey="_id"
          size="small"
          loading={loading}
          scroll={{ x: true }}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} requests` }}
          locale={{ emptyText: `No ${statusFilter} requests.` }}
        />
      </Card>

      {handling && (
        <HandleModal
          request={handling.request}
          action={handling.action}
          onClose={() => setHandling(null)}
          onDone={() => { setHandling(null); load(); }}
        />
      )}
    </div>
  );
}

function HandleModal({ request, action, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      await api.post(`/reception/requests/${request._id}/${action}`, {
        responseNote: v.responseNote || '',
      });
      onDone();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const member = request.memberId;

  return (
    <Modal
      title={action === 'approve' ? 'Approve request' : 'Reject request'}
      open onCancel={onClose} footer={null} destroyOnHidden
    >
      <ErrorBox error={error} />
      <div style={{ marginBottom: 12, padding: '10px 12px', background: '#f8f7ff', borderRadius: 8 }}>
        <Text strong>{member?.fullName}</Text>
        <div><Text type="secondary">{member?.memberCode} · {TYPE_LABEL[request.type] || request.type}</Text></div>
        {request.note && <div style={{ marginTop: 4 }}><Text type="secondary">"{request.note}"</Text></div>}
      </div>

      {action === 'approve' && (
        <Alert type="info"
          title="Approving tells the member their request was accepted. You still need to action it manually (e.g. sell subscription, process freeze)."
          showIcon style={{ marginBottom: 12 }}
        />
      )}

      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item
          label={action === 'approve' ? 'Response note (optional)' : 'Rejection reason (required)'}
          name="responseNote"
          rules={action === 'reject' ? [{ required: true, message: 'Required' }] : []}
        >
          <Input.TextArea rows={3}
            placeholder={action === 'approve'
              ? 'e.g. Please come to reception to complete the renewal…'
              : 'e.g. No availability for that date…'}
          />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}
            danger={action === 'reject'}>
            {action === 'approve' ? 'Approve' : 'Reject'}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}
