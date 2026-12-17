import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Table, Button, Modal, Form, Input, Select, Space, Card, Tag, Typography, Row, Col, Statistic } from 'antd';
import { DownloadOutlined, PrinterOutlined } from '@ant-design/icons';
import api, { fmt, fmtDateTime, downloadCsv, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';
import { ReceiptSheet, printArea } from '../components/Print.jsx';

const { Title, Text } = Typography;

export default function Payments() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('');
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [receiptP, setReceiptP] = useState(null);
  const [voidP, setVoidP] = useState(null);
  const [summary, setSummary] = useState(null);
  const [summaryDate, setSummaryDate] = useState(todayStr());
  const [loading, setLoading] = useState(false);

  // Fire all three requests in parallel on mount
  useEffect(() => {
    setLoading(true);
    const params = { from: from || undefined, to: to || undefined, method: method || undefined, branchId: branchId || undefined };
    Promise.all([
      api.get('/branches').catch(() => ({ data: { branches: [] } })),
      api.get('/payments', { params }),
      api.get('/payments/summary/daily', { params: { date: summaryDate, branchId: branchId || undefined } }).catch(() => ({ data: null })),
    ]).then(([bRes, pRes, sRes]) => {
      setBranches(bRes.data.branches || []);
      setRows(pRes.data.payments);
      setSummary(sRes.data);
      setError('');
    }).catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []); // mount only

  // Re-fetch payments when filters change
  useEffect(() => {
    setLoading(true);
    api.get('/payments', { params: { from: from || undefined, to: to || undefined, method: method || undefined, branchId: branchId || undefined } })
      .then((r) => { setRows(r.data.payments); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [from, to, method, branchId]);

  // Re-fetch summary when date or branch changes
  useEffect(() => {
    api.get('/payments/summary/daily', { params: { date: summaryDate, branchId: branchId || undefined } })
      .then((r) => setSummary(r.data))
      .catch(() => setSummary(null));
  }, [summaryDate, branchId]);

  const verificationColor = { verified: 'success', pending: 'warning', rejected: 'error', not_required: 'default' };

  const columns = [
    { title: 'Receipt', dataIndex: 'receiptNo', key: 'receipt', render: (n) => n || '—' },
    { title: 'Date', dataIndex: 'paidAt', key: 'date', render: fmtDateTime },
    { title: 'Member', dataIndex: 'memberId', key: 'member', render: (m) => m ? <Link className="link" to={`/members/${m._id}`}>{m.fullName}</Link> : '—' },
    { title: 'Amount', dataIndex: 'amount', key: 'amount', render: (a) => <strong>{fmt(a)} ETB</strong> },
    { title: 'Method', dataIndex: 'method', key: 'method', render: (m) => <Tag>{m}</Tag> },
    { title: 'Reference', dataIndex: 'transferReference', key: 'ref', render: (r) => r || '—' },
    { title: 'Verification', dataIndex: 'verificationStatus', key: 'verify', render: (s) => <Tag color={verificationColor[s] || 'default'}>{s}</Tag> },
    { title: 'Staff', dataIndex: 'receivedByName', key: 'staff' },
    {
      title: '', key: 'actions',
      render: (_, p) => (
        <Space>
          <Button size="small" icon={<PrinterOutlined />} onClick={() => setReceiptP(p)}>Receipt</Button>
          {user.role === 'owner' && !p.voided && p.type === 'payment' && (
            <Button size="small" danger onClick={() => setVoidP(p)}>Void</Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12 }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>Payments</Title>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/payments', { from, to, method, branchId })}>Export CSV</Button>
      </div>
      <ErrorBox error={error} />

      <Card title="Daily till summary" style={{ marginBottom: 16 }}>
        <Row gutter={[16, 8]} align="middle">
          <Col xs={24} sm={6}>
            <label style={{ fontSize: 12, color: '#888' }}>Date</label>
            <Input type="date" value={summaryDate} onChange={(e) => setSummaryDate(e.target.value)} style={{ width: '100%' }} />
          </Col>
          {user.role === 'owner' && (
            <Col xs={24} sm={6}>
              <label style={{ fontSize: 12, color: '#888' }}>Branch</label>
              <Select value={branchId} onChange={setBranchId} style={{ width: '100%' }}>
                <Select.Option value="">My scope</Select.Option>
                {branches.map((b) => <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>)}
              </Select>
            </Col>
          )}
        </Row>
        {summary && (
          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col><Statistic title="Cash" value={fmt(summary.cash)} suffix="ETB" /></Col>
            <Col><Statistic title="Transfer" value={fmt(summary.transfer)} suffix="ETB" /></Col>
            {parseFloat(summary.reversals) > 0 && <Col><Statistic title="Reversals" value={fmt(summary.reversals)} suffix="ETB" valueStyle={{ color: '#b3261e' }} /></Col>}
            <Col><Statistic title="Net" value={fmt(summary.net)} suffix="ETB" valueStyle={{ color: '#0f6b5c' }} /></Col>
            <Col><Statistic title="Payments" value={summary.payments} /></Col>
          </Row>
        )}
        {!summary && <Text type="secondary">No summary for this day.</Text>}
      </Card>

      <Card>
        <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
          <Col xs={12} sm={5}><label style={{ fontSize: 12, color: '#888' }}>From</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Col>
          <Col xs={12} sm={5}><label style={{ fontSize: 12, color: '#888' }}>To</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Col>
          <Col xs={12} sm={4}>
            <label style={{ fontSize: 12, color: '#888' }}>Method</label>
            <Select value={method} onChange={setMethod} style={{ width: '100%' }}>
              <Select.Option value="">All</Select.Option>
              <Select.Option value="cash">Cash</Select.Option>
              <Select.Option value="transfer">Transfer</Select.Option>
            </Select>
          </Col>
        </Row>
        <Table
          dataSource={rows || []}
          columns={columns}
          rowKey="_id"
          loading={loading}
          size="small"
          scroll={{ x: true }}
          rowClassName={(p) => p.voided ? 'ant-table-row-strikethrough' : ''}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} payments` }}
          locale={{ emptyText: 'No payments match the filters.' }}
          footer={() => <Text type="secondary">Payments can never be edited or deleted. The Owner only can void with a reason.</Text>}
        />
      </Card>

      <Modal title="Receipt" open={!!receiptP} onCancel={() => setReceiptP(null)}
        footer={<Space><Button type="primary" icon={<PrinterOutlined />} onClick={() => printArea('receipt-sheet')}>Print / Save PDF</Button><Button onClick={() => setReceiptP(null)}>Close</Button></Space>}>
        {receiptP && <ReceiptSheet payment={receiptP} member={receiptP.memberId} branch={branches.find((b) => b._id === receiptP.branchId) || null} />}
      </Modal>

      {voidP && <VoidModal payment={voidP} onClose={() => setVoidP(null)} onDone={() => { setVoidP(null); window.location.reload(); }} />}
    </div>
  );
}

function VoidModal({ payment, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (values) => {
    setLoading(true); setError('');
    try { await api.post(`/payments/${payment._id}/void`, { reason: values.reason }); onDone(); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={`Void ${payment.receiptNo || 'payment'}`} open onCancel={onClose}
      footer={<Space><Button danger loading={loading} onClick={() => form.submit()}>Void payment</Button><Button onClick={onClose}>Keep it</Button></Space>}>
      <ErrorBox error={error} />
      <Text type="secondary">Amount {fmt(payment.amount)} ETB. Voiding creates a reversing record — history is never erased.</Text>
      <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 12 }}>
        <Form.Item label="Reason" name="reason" rules={[{ required: true, message: 'Reason is required' }]}>
          <Input placeholder="e.g. wrong amount entered" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
