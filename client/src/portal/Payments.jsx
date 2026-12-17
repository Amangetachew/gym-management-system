import React, { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Alert } from 'antd';
import api, { fmt, fmtDateTime, fmtDate } from '../api.js';

const { Title, Text } = Typography;

export default function PortalPayments() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/me/payments')
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert type="error" title={error} showIcon />;

  const columns = [
    { title: 'Receipt', dataIndex: 'receiptNo', key: 'r', render: (n) => n || '—' },
    { title: 'Date', dataIndex: 'paidAt', key: 'd', render: fmtDateTime },
    { title: 'Plan', key: 'plan', render: (_, p) => p.subscriptionId?.planName || '—' },
    { title: 'Amount', dataIndex: 'amount', key: 'a', render: (a, p) => (
      <span style={p.voided ? { textDecoration: 'line-through', color: '#999' } : {}}>
        {fmt(a)} ETB
      </span>
    )},
    { title: 'Method', dataIndex: 'method', key: 'm', render: (m) => <Tag>{m}</Tag> },
  ];

  return (
    <div>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Finance</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY PAYMENTS</h1>
      <Card style={{ border: '1px solid var(--border)', borderRadius: 10 }}>
        <Table
          dataSource={data?.payments || []}
          columns={columns}
          rowKey="_id"
          size="small"
          loading={!data}
          pagination={{ pageSize: 20 }}
          locale={{ emptyText: 'No payments yet.' }}
          footer={() => <Text type="secondary">Payments are recorded by the gym. Contact the gym for receipts.</Text>}
        />
      </Card>
    </div>
  );
}
