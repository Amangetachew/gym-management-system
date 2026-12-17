import React, { useEffect, useState } from 'react';
import { Card, Button, Modal, Form, Input, InputNumber, Row, Col, Tag, Typography, Space, Descriptions } from 'antd';
import { PlusOutlined, EditOutlined } from '@ant-design/icons';
import api from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function Branches() {
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = () => api.get('/branches').then((r) => setBranches(r.data.branches || [])).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12 }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>Branches & Settings</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>New branch</Button>
      </div>
      <ErrorBox error={error} />

      <Row gutter={[16, 16]}>
        {branches.map((b) => (
          <Col xs={24} lg={12} key={b._id}>
            <Card
              title={<Space><strong>{b.name}</strong><Tag>{b.code}</Tag></Space>}
              extra={<Button icon={<EditOutlined />} onClick={() => setEditing(b)}>Edit</Button>}
            >
              <Text type="secondary">{b.address || 'No address'} · {b.phone || 'No phone'}</Text>
              <Descriptions column={1} size="small" style={{ marginTop: 12 }}>
                <Descriptions.Item label="Gym name">{b.settings?.gymName || '—'}</Descriptions.Item>
                <Descriptions.Item label="Expiring-soon window">{b.settings?.expiringSoonDays} days</Descriptions.Item>
                <Descriptions.Item label="Freeze min / max">{b.settings?.freezeMinDays} / {b.settings?.freezeMaxDays} days</Descriptions.Item>
                <Descriptions.Item label="Receptionist max discount">{b.settings?.receptionistMaxDiscountPct}%</Descriptions.Item>
                <Descriptions.Item label="Session timeout">{b.settings?.sessionTimeoutMinutes} min</Descriptions.Item>
                <Descriptions.Item label="Check-in repeat window">{b.settings?.checkinRepeatMinutes} min</Descriptions.Item>
                <Descriptions.Item label="Receipt footer">{b.settings?.receiptFooter}</Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>
        ))}
      </Row>

      <Text type="secondary" style={{ display: 'block', marginTop: 12 }}>Adding a third branch requires only configuration, not code changes.</Text>

      {(creating || editing) && (
        <BranchModal
          branch={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onDone={() => { setCreating(false); setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function BranchModal({ branch, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const s = branch?.settings || {};
    form.setFieldsValue({
      name: branch?.name || '', code: branch?.code || '',
      address: branch?.address || '', phone: branch?.phone || '',
      gymName: s.gymName || '', openingHours: s.openingHours || '',
      receiptFooter: s.receiptFooter || 'Thank you. Please keep this receipt.',
      expiringSoonDays: s.expiringSoonDays ?? 7,
      freezeMinDays: s.freezeMinDays ?? 7,
      freezeMaxDays: s.freezeMaxDays ?? 30,
      receptionistMaxDiscountPct: s.receptionistMaxDiscountPct ?? 10,
      sessionTimeoutMinutes: s.sessionTimeoutMinutes ?? 30,
      checkinRepeatMinutes: s.checkinRepeatMinutes ?? 5,
    });
  }, [branch]);

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      const { name, code, address, phone, ...settings } = values;
      if (branch) await api.put(`/branches/${branch._id}`, { name, code, address, phone, settings });
      else await api.post('/branches', { name, code, address, phone, settings });
      onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={branch ? `Edit ${branch.name}` : 'New branch'} open onCancel={onClose} footer={null} destroyOnClose width={640}>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Row gutter={12}>
          <Col xs={24} sm={14}><Form.Item label="Branch name" name="name" rules={[{ required: true }]}><Input /></Form.Item></Col>
          <Col xs={24} sm={10}><Form.Item label="Short code (e.g. G1)" name="code" rules={[{ required: true }]}><Input placeholder="G3" /></Form.Item></Col>
        </Row>
        <Row gutter={12}>
          <Col xs={24} sm={14}><Form.Item label="Address" name="address"><Input /></Form.Item></Col>
          <Col xs={24} sm={10}><Form.Item label="Phone" name="phone"><Input /></Form.Item></Col>
        </Row>
        <Row gutter={12}>
          <Col xs={24} sm={12}><Form.Item label="Gym name on receipts" name="gymName"><Input /></Form.Item></Col>
          <Col xs={24} sm={12}><Form.Item label="Opening hours" name="openingHours"><Input placeholder="06:00 - 22:00" /></Form.Item></Col>
        </Row>
        <Form.Item label="Receipt footer text" name="receiptFooter"><Input /></Form.Item>

        <Title level={5}>Rules</Title>
        <Row gutter={12}>
          <Col xs={12} sm={8}><Form.Item label="Expiring-soon days" name="expiringSoonDays"><InputNumber min={1} max={60} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} sm={8}><Form.Item label="Freeze min days" name="freezeMinDays"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} sm={8}><Form.Item label="Freeze max days" name="freezeMaxDays"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} sm={8}><Form.Item label="Receptionist max discount %" name="receptionistMaxDiscountPct"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} sm={8}><Form.Item label="Session timeout (min)" name="sessionTimeoutMinutes"><InputNumber min={5} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} sm={8}><Form.Item label="Check-in repeat window (min)" name="checkinRepeatMinutes"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>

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
