import React, { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Select, Space, Card, Tag, Typography } from 'antd';
import { PlusOutlined, KeyOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function Staff() {
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [loading, setLoading] = useState(false);

  // Fire branches + users in parallel on mount
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/branches').catch(() => ({ data: { branches: [] } })),
      api.get('/users'),
    ]).then(([bRes, uRes]) => {
      setBranches(bRes.data.branches || []);
      setUsers(uRes.data.users);
      setError('');
    }).catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const load = () => {
    api.get('/users').then((r) => { setUsers(r.data.users); setError(''); })
      .catch((e) => setError(e.message));
  };

  const toggle = (u) => {
    Modal.confirm({
      title: u.active ? `Deactivate ${u.name}?` : `Reactivate ${u.name}?`,
      content: u.active ? 'They will no longer be able to log in. Past records are kept.' : 'This will restore their access.',
      okButtonProps: u.active ? { danger: true } : {},
      onOk: async () => {
        try { await api.put(`/users/${u._id}`, { active: !u.active }); load(); }
        catch (e) { setError(e.message); }
      },
    });
  };

  const columns = [
    { title: 'Name', dataIndex: 'name', key: 'name', render: (n) => <strong>{n}</strong> },
    { title: 'Role', dataIndex: 'role', key: 'role', render: (r) => <Tag color={r === 'receptionist' ? 'processing' : 'default'}>{r}</Tag> },
    { title: 'Branch', dataIndex: ['branchId', 'name'], key: 'branch', render: (_, u) => u.branchId?.name || '—' },
    { title: 'Phone', dataIndex: 'phone', key: 'phone', render: (p) => p || '—' },
    { title: 'Last login', dataIndex: 'lastLoginAt', key: 'login', render: (d) => d ? fmtDateTime(d) : 'never' },
    { title: 'Status', dataIndex: 'active', key: 'status', render: (a) => <Tag color={a ? 'success' : 'error'}>{a ? 'Active' : 'Deactivated'}</Tag> },
    {
      title: '', key: 'actions',
      render: (_, u) => (
        <Space>
          <Button size="small" icon={<KeyOutlined />} onClick={() => setResetting(u)}>Reset password</Button>
          <Button size="small" danger={u.active} onClick={() => toggle(u)}>{u.active ? 'Deactivate' : 'Reactivate'}</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12 }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>Staff accounts</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New staff account</Button>
      </div>
      <ErrorBox error={error} />
      <Card>
        <Table dataSource={users} columns={columns} rowKey="_id" loading={loading} size="small" scroll={{ x: true }}
          locale={{ emptyText: 'No staff accounts yet.' }} pagination={false} />
      </Card>

      {creating && <StaffModal branches={branches} onClose={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} />}
      {resetting && <ResetModal user={resetting} onClose={() => setResetting(null)} />}
    </div>
  );
}

function StaffModal({ branches, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tempPwd, setTempPwd] = useState('');

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      const r = await api.post('/users', values);
      if (r.data.tempPassword) setTempPwd(r.data.tempPassword);
      else onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  if (tempPwd) {
    return (
      <Modal title="Account created" open onCancel={onDone} footer={<Button type="primary" onClick={onDone}>Done</Button>}>
        <p>Give this temporary password to <strong>{form.getFieldValue('name')}</strong>. It must be changed at the next login. Shown only once.</p>
        <div style={{ fontFamily: 'monospace', fontSize: '1.3rem', background: '#f5f5f5', padding: 12, borderRadius: 8, textAlign: 'center' }}>{tempPwd}</div>
      </Modal>
    );
  }

  return (
    <Modal title="New staff account" open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit} initialValues={{ role: 'receptionist', branchId: branches[0]?._id }}>
        <Form.Item label="Full name" name="name" rules={[{ required: true }]}><Input /></Form.Item>
        <Space style={{ display: 'flex', gap: 12 }}>
          <Form.Item label="Role" name="role" rules={[{ required: true }]} style={{ flex: 1 }}>
            <Select>
              <Select.Option value="receptionist">Receptionist</Select.Option>
              <Select.Option value="trainer">Trainer</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="Branch" name="branchId" rules={[{ required: true }]} style={{ flex: 1 }}>
            <Select>{branches.map((b) => <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>)}</Select>
          </Form.Item>
        </Space>
        <Form.Item label="Phone (used for login)" name="phone">
          <Input placeholder="09…" />
        </Form.Item>
        <Form.Item label="Password (leave blank to auto-generate)" name="password">
          <Input.Password placeholder="auto-generate" minLength={8} />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={loading}>Create</Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}

function ResetModal({ user, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tempPwd, setTempPwd] = useState('');

  const reset = async () => {
    setLoading(true); setError('');
    try {
      const r = await api.post(`/users/${user._id}/reset-password`, {});
      setTempPwd(r.data.tempPassword);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  if (tempPwd) {
    return (
      <Modal title="Temporary password issued" open onCancel={onClose} footer={<Button type="primary" onClick={onClose}>Done</Button>}>
        <p>Give this to <strong>{user.name}</strong>. Must be changed at next login. Shown only once.</p>
        <div style={{ fontFamily: 'monospace', fontSize: '1.3rem', background: '#f5f5f5', padding: 12, borderRadius: 8, textAlign: 'center' }}>{tempPwd}</div>
      </Modal>
    );
  }

  return (
    <Modal title={`Reset password — ${user.name}`} open onCancel={onClose}
      footer={<Space><Button type="primary" loading={loading} onClick={reset}>Issue temporary password</Button><Button onClick={onClose}>Cancel</Button></Space>}>
      <ErrorBox error={error} />
      <p>A new temporary password will be generated and shown once. No email or SMS is used.</p>
    </Modal>
  );
}
