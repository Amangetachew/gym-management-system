import React, { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Space, Card, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import api, { fmt } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function Plans() {
  const { user } = useAuth();
  const [plans, setPlans] = useState([]);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);

  // Fire branches + plans in parallel on mount
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/branches').catch(() => ({ data: { branches: [] } })),
      api.get('/plans', { params: { branchId: branchId || undefined, all: '1' } }),
    ]).then(([bRes, pRes]) => {
      setBranches(bRes.data.branches || []);
      setPlans(pRes.data.plans);
      setError('');
    }).catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []); // mount only

  const load = () => {
    setLoading(true);
    api.get('/plans', { params: { branchId: branchId || undefined, all: '1' } })
      .then((r) => { setPlans(r.data.plans); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  // Re-fetch plans when branch filter changes (skip on mount — handled above)
  const isMounted = React.useRef(false);
  useEffect(() => {
    if (!isMounted.current) { isMounted.current = true; return; }
    load();
  }, [branchId]);

  const deactivate = async (p) => {
    Modal.confirm({
      title: `Deactivate "${p.name}"?`,
      content: 'It will keep its history but cannot be sold.',
      okText: 'Deactivate', okButtonProps: { danger: true },
      onOk: async () => {
        try { await api.put(`/plans/${p._id}`, { active: false }); load(); }
        catch (e) { setError(e.message); }
      },
    });
  };

  const columns = [
    { title: 'Branch', dataIndex: ['branchId', 'name'], key: 'branch', render: (_, p) => p.branchId?.name || '—' },
    { title: 'Name', dataIndex: 'name', key: 'name', render: (n) => <strong>{n}</strong> },
    { title: 'Amharic name', dataIndex: 'nameAm', key: 'nameAm', render: (n) => n || '—' },
    { title: 'Duration', dataIndex: 'durationMonths', key: 'duration', render: (d) => `${d} month(s)` },
    { title: 'Price', dataIndex: 'price', key: 'price', render: (p) => `${fmt(p)} ETB` },
    { title: 'Sold', dataIndex: 'soldCount', key: 'sold' },
    { title: 'Status', dataIndex: 'active', key: 'status', render: (a) => <Tag color={a ? 'success' : 'default'}>{a ? 'Active' : 'Inactive'}</Tag> },
    ...(user.role === 'owner' ? [{
      title: '', key: 'actions',
      render: (_, p) => (
        <Space>
          <Button size="small" onClick={() => setEditing(p)}>Edit</Button>
          {p.active && <Button size="small" danger onClick={() => deactivate(p)}>Deactivate</Button>}
        </Space>
      ),
    }] : []),
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>Membership plans</Title>
        {user.role === 'owner' && (
          <Space>
            <Select value={branchId} onChange={setBranchId} style={{ width: 180 }}>
              <Select.Option value="">All branches</Select.Option>
              {branches.map((b) => <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>)}
            </Select>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New plan</Button>
          </Space>
        )}
      </div>

      <ErrorBox error={error} />
      {user.role !== 'owner' && <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>View only — plans are managed by the Owner.</Text>}

      <Card>
        <Table dataSource={plans} columns={columns} rowKey="_id" loading={loading} size="small" scroll={{ x: true }}
          pagination={false}
          footer={() => <Text type="secondary">Price changes never affect subscriptions already sold. Sold plans are deactivated, never deleted.</Text>}
        />
      </Card>

      {(creating || editing) && (
        <PlanModal
          plan={editing} branches={branches}
          onClose={() => { setCreating(false); setEditing(null); }}
          onDone={() => { setCreating(false); setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function PlanModal({ plan, branches, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (plan) {
      form.setFieldsValue({ branchId: plan.branchId?._id || plan.branchId, name: plan.name, nameAm: plan.nameAm, durationMonths: plan.durationMonths, price: String(plan.price) });
    } else {
      form.setFieldsValue({ branchId: branches[0]?._id, durationMonths: 1 });
    }
  }, [plan]);

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      if (plan) await api.put(`/plans/${plan._id}`, values);
      else await api.post('/plans', values);
      onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={plan ? 'Edit plan' : 'New plan'} open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        {!plan && (
          <Form.Item label="Branch" name="branchId" rules={[{ required: true }]}>
            <Select>{branches.map((b) => <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>)}</Select>
          </Form.Item>
        )}
        <Form.Item label="Name (English)" name="name" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item label="Name (Amharic, optional)" name="nameAm"><Input /></Form.Item>
        <Space style={{ width: '100%', display: 'flex', gap: 12 }}>
          <Form.Item label="Duration (months)" name="durationMonths" rules={[{ required: true }]} style={{ flex: 1 }}>
            <Input type="number" min={1} max={60} />
          </Form.Item>
          <Form.Item label="Price (ETB)" name="price" rules={[{ required: true }]} style={{ flex: 1 }}>
            <Input type="number" min={1} step="0.01" />
          </Form.Item>
        </Space>
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={loading}>Save</Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}
