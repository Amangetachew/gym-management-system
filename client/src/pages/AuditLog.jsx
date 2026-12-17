import React, { useEffect, useState } from 'react';
import { Table, Input, Select, Card, Row, Col, Tag, Typography } from 'antd';import api, { fmtDateTime } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function AuditLog() {
  const [rows, setRows] = useState([]);
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get('/audit', { params: { action: action || undefined, entity: entity || undefined, from: from || undefined, to: to || undefined } })
      .then((r) => { setRows(r.data.rows); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [action, entity, from, to]);

  const columns = [
    { title: 'When', dataIndex: 'createdAt', key: 'when', render: fmtDateTime, width: 160 },
    {
      title: 'User', dataIndex: 'userName', key: 'user',
      render: (name, r) => <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span>{name}</span><Tag>{r.userRole}</Tag></span>,
    },
    { title: 'Action', dataIndex: 'action', key: 'action', render: (a) => <strong>{a}</strong> },
    { title: 'Entity', dataIndex: 'entity', key: 'entity', render: (e) => <Tag>{e}</Tag> },
    {
      title: 'Detail', dataIndex: 'detail', key: 'detail',
      render: (d, r) => d || (r.after ? JSON.stringify(r.after).slice(0, 120) : '—'),
    },
  ];

  return (
    <div>
      <Title level={3}>Audit log</Title>
      <Text type="secondary">Who did what and when. Entries are append-only and kept for at least 2 years.</Text>

      <ErrorBox error={error} />

      <Card style={{ margin: '16px 0' }}>
        <Row gutter={[12, 8]}>
          <Col xs={24} sm={8}>
            <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 4 }}>Action contains</label>
            <Input value={action} onChange={(e) => setAction(e.target.value)} placeholder="payment.void, member.update…" allowClear />
          </Col>
          <Col xs={12} sm={4}>
            <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 4 }}>Entity</label>
            <Select value={entity} onChange={setEntity} style={{ width: '100%' }} allowClear placeholder="All">
              {['member','subscription','payment','plan','user','branch','freeze'].map((e) => (
                <Select.Option key={e} value={e}>{e}</Select.Option>
              ))}
            </Select>
          </Col>
          <Col xs={12} sm={4}>
            <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 4 }}>From</label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Col>
          <Col xs={12} sm={4}>
            <label style={{ fontSize: 12, color: '#888', display: 'block', marginBottom: 4 }}>To</label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Col>
        </Row>
      </Card>

      <Card>
        <Table
          dataSource={rows}
          columns={columns}
          rowKey="_id"
          loading={loading}
          size="small"
          scroll={{ x: true }}
          pagination={{ pageSize: 50, showTotal: (t) => `${t} entries` }}
          locale={{ emptyText: 'No audit entries match.' }}
        />
      </Card>
    </div>
  );
}
