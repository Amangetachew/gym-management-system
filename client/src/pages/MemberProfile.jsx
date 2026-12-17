import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Card, Button, Modal, Form, Input, Select, Space, Table, Tag, Typography,
  Descriptions, Avatar, Row, Col, Alert, Tabs
} from 'antd';
import {
  EditOutlined, PrinterOutlined, ArrowLeftOutlined, PauseCircleOutlined,
  DollarOutlined, IdcardOutlined, StopOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import api, { fmt, fmtDate, fmtDateTime, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge, ErrorBox } from '../components/ui.jsx';
import { ReceiptSheet, CardSheet, makeQr, printArea } from '../components/Print.jsx';
import MemberFormModal from '../components/MemberFormModal.jsx';

const { Title, Text } = Typography;

export default function MemberProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [modal, setModal] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [modalSub, setModalSub] = useState(null);
  const [receiptPayment, setReceiptPayment] = useState(null);
  const [qr, setQr] = useState('');

  const load = () => api.get(`/members/${id}`).then((r) => setData(r.data)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  const m = data?.member;
  const branch = m?.branchId;
  const openFreeze = data?.freezes?.find((f) => !f.actualEndDate);
  const currentSub = data?.subs?.find((s) => ['active', 'expiring_soon', 'scheduled', 'frozen'].includes(s.status))
    || (data?.subs?.length ? data.subs[0] : null);

  useEffect(() => {
    if (modal === 'card' && m) makeQr(m.memberCode).then(setQr);
  }, [modal, m]);

  if (error && !m) return <ErrorBox error={error} />;
  if (!m) return <Text type="secondary">Loading profile…</Text>;

  const subColumns = [
    { title: 'Plan', dataIndex: 'planName', key: 'plan' },
    { title: 'Start', dataIndex: 'startDate', key: 'start', render: fmtDate },
    { title: 'End', dataIndex: 'endDate', key: 'end', render: fmtDate },
    { title: 'Status', dataIndex: 'status', key: 'status', render: (s) => <StatusBadge status={s} /> },
    { title: 'List price', dataIndex: 'listPrice', key: 'list', render: (p) => `${fmt(p)} ETB` },
    { title: 'Discount', dataIndex: 'discountAmount', key: 'disc', render: (d) => `${fmt(d)} ETB` },
    { title: 'Final', dataIndex: 'finalPrice', key: 'final', render: (p) => <strong>{fmt(p)} ETB</strong> },
    {
      title: '', key: 'actions',
      render: (_, s) => s.status !== 'cancelled' && s.status !== 'expired' ? (
        <Button size="small" danger onClick={() => { setModalSub(s); setModal('cancel'); }}>Cancel</Button>
      ) : null,
    },
  ];

  const paymentColumns = [
    { title: 'Receipt', dataIndex: 'receiptNo', key: 'receipt', render: (n) => n || '—' },
    { title: 'Date', dataIndex: 'paidAt', key: 'date', render: fmtDateTime },
    { title: 'Amount', dataIndex: 'amount', key: 'amount', render: (a, p) => <span style={p.voided ? { textDecoration: 'line-through', color: '#999' } : {}}>{fmt(a)} ETB</span> },
    { title: 'Method', dataIndex: 'method', key: 'method', render: (m) => <Tag>{m}</Tag> },
    {
      title: '', key: 'actions',
      render: (_, p) => <Button size="small" icon={<PrinterOutlined />} onClick={() => { setReceiptPayment(p); setModal('receipt'); }}>Receipt</Button>,
    },
  ];

  const attendanceColumns = [
    { title: 'When', dataIndex: 'scannedAt', key: 'when', render: fmtDateTime },
    {
      title: 'Result', dataIndex: 'result', key: 'result',
      render: (r) => <Tag color={r === 'allowed' || r === 'exception' ? 'success' : r === 'duplicate' ? 'warning' : 'error'}>{r}</Tag>,
    },
    { title: 'Reason', dataIndex: 'reason', key: 'reason', render: (r) => r || '—' },
  ];

  const tabItems = [
    {
      key: 'subs', label: 'Subscriptions',
      children: (
        <>
          {openFreeze && (
            <Alert type="info" style={{ marginBottom: 12 }}
              title={`❄ Frozen since ${fmtDate(openFreeze.startDate)}${openFreeze.plannedEndDate ? ` until ${fmtDate(openFreeze.plannedEndDate)}` : ''} — ${openFreeze.reason}.`}
              action={<Button size="small" onClick={async () => {
                try { await api.post(`/freezes/${openFreeze._id}/end`); setOk('Freeze ended; end date extended.'); load(); } catch (e) { setError(e.message); }
              }}>End freeze now</Button>}
            />
          )}
          <Table dataSource={data.subs} columns={subColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />
          {data.freezes.length > 0 && (
            <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              Freeze history: {data.freezes.map((f) => `${fmtDate(f.startDate)}${f.actualEndDate ? `–${fmtDate(f.actualEndDate)}` : ' (open)'} (${f.daysApplied || 0}d)`).join('; ')}
            </Text>
          )}
        </>
      ),
    },
    {
      key: 'payments', label: 'Payments',
      children: <Table dataSource={data.payments} columns={paymentColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />,
    },
    {
      key: 'attendance', label: 'Attendance',
      children: <Table dataSource={data.attendance.slice(0, 30)} columns={attendanceColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />,
    },
  ];

  return (
    <div>
      {error && <ErrorBox error={error} />}
      {ok && <Alert type="success" title={ok} showIcon style={{ marginBottom: 12 }} />}

      <Card style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]} align="middle" wrap>
          <Col flex="none">
            <Avatar
              size={80}
              src={m.photoUrl ? `/api/files/${m.photoUrl.split('/').pop()}` : undefined}
              style={{ background: '#0f6b5c', fontSize: 32, borderRadius: 10 }}
            >
              {!m.photoUrl && m.fullName?.[0]?.toUpperCase()}
            </Avatar>
          </Col>
          <Col flex="1">
            <Title level={4} style={{ margin: 0 }}>{m.fullName}</Title>
            <Space wrap style={{ marginTop: 4 }}>
              <Text strong>{m.memberCode}</Text>
              <Text>{m.phone}</Text>
              <Text type="secondary">ID: {m.idNumber}</Text>
            </Space>
            <div style={{ marginTop: 6 }}>
              <StatusBadge status={m.currentStatus} />
              {m.membershipEndDate && <Text type="secondary" style={{ marginLeft: 8 }}>ends {fmtDate(m.membershipEndDate)}</Text>}
              {!m.active && <Tag color="error" style={{ marginLeft: 8 }}>DEACTIVATED</Tag>}
            </div>
            <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
              {branch?.name} · joined {fmtDate(m.joinDate)}
              {m.emergencyName ? ` · emergency: ${m.emergencyName} ${m.emergencyPhone}` : ''}
            </Text>
            {m.notes && <Text type="secondary" style={{ display: 'block' }}>Notes: {m.notes}</Text>}
          </Col>
          <Col flex="none">
            <Space wrap>
              <Button type="primary" icon={<DollarOutlined />} onClick={() => setModal('sell')}>
                {currentSub && ['active', 'expiring_soon', 'scheduled'].includes(currentSub.status) ? 'Renew' : 'Sell subscription'}
              </Button>
              {['active', 'expiring_soon'].includes(m.currentStatus) && !openFreeze && (
                <Button icon={<PauseCircleOutlined />} onClick={() => { setModalSub(currentSub); setModal('freeze'); }}>Freeze</Button>
              )}
              <Button icon={<IdcardOutlined />} onClick={() => setModal('card')}>Card</Button>
              <Button icon={<EditOutlined />} onClick={() => setEditOpen(true)}>Edit</Button>
            </Space>
            <Space style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap' }}>
              <Link to="/members"><Button size="small" icon={<ArrowLeftOutlined />}>Back</Button></Link>
              {m.active ? (
                <Button size="small" danger icon={<StopOutlined />} onClick={async () => {
                  try { await api.post(`/members/${id}/deactivate`); setOk('Member deactivated.'); load(); } catch (e) { setError(e.message); }
                }}>Deactivate</Button>
              ) : (
                <Button size="small" icon={<CheckCircleOutlined />} onClick={async () => {
                  try { await api.post(`/members/${id}/activate`); setOk('Member reactivated.'); load(); } catch (e) { setError(e.message); }
                }}>Reactivate</Button>
              )}
              <Button size="small" onClick={async () => {
                try { await api.post(`/members/${id}/card/reprint`); setModal('card'); } catch (e) { setError(e.message); }
              }}>Reprint card</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card>
        <Tabs items={tabItems} />
      </Card>

      {modal === 'sell' && <SellModal member={m} branch={branch} user={user} onClose={() => setModal(null)} onDone={(payment) => { setModal(null); load(); if (payment) { setReceiptPayment(payment); setModal('receipt'); } }} />}
      <MemberFormModal
        open={editOpen}
        memberId={id}
        onClose={() => setEditOpen(false)}
        onDone={() => { setEditOpen(false); load(); }}
      />
      {modal === 'freeze' && <FreezeModal sub={modalSub} onClose={() => setModal(null)} onDone={() => { setModal(null); load(); }} />}
      {modal === 'cancel' && <CancelModal sub={modalSub} onClose={() => setModal(null)} onDone={() => { setModal(null); load(); }} />}
      {modal === 'card' && (
        <Modal title="Membership card" open onCancel={() => setModal(null)}
          footer={<Space><Button type="primary" icon={<PrinterOutlined />} onClick={() => printArea('card-sheet')}>Print card</Button><Button onClick={() => setModal(null)}>Close</Button></Space>}>
          <CardSheet member={m} branch={branch} qrDataUrl={qr} />
        </Modal>
      )}
      {modal === 'receipt' && receiptPayment && (
        <Modal title="Receipt" open onCancel={() => setModal(null)}
          footer={<Space><Button type="primary" icon={<PrinterOutlined />} onClick={() => printArea('receipt-sheet')}>Print</Button><Button onClick={() => setModal(null)}>Close</Button></Space>}>
          <ReceiptSheet payment={receiptPayment} member={m} branch={branch} />
        </Modal>
      )}
    </div>
  );
}

function SellModal({ member, branch, user, onClose, onDone }) {
  const [form] = Form.useForm();
  const [plans, setPlans] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const discountType = Form.useWatch('discountType', form) || 'none';
  const method = Form.useWatch('method', form) || 'cash';

  useEffect(() => {
    // Fetch plans once on mount
    api.get('/plans', { params: { branchId: branch._id } }).then((r) => {
      setPlans(r.data.plans);
      if (r.data.plans[0]) form.setFieldValue('planId', r.data.plans[0]._id);
    }).catch((e) => setError(e.message));
    form.setFieldsValue({ startDate: todayStr(), discountType: 'none', method: 'cash' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshPreview = async () => {
    const vals = form.getFieldsValue();
    if (!vals.planId) return;
    try {
      const r = await api.get('/subscriptions/preview', {
        params: {
          memberId: member._id, planId: vals.planId,
          startDate: vals.startDate, discountType: vals.discountType,
          discountValue: vals.discountValue,
        },
      });
      setPreview(r.data);
    } catch { setPreview(null); }
  };

  // Only re-fetch preview when price-relevant fields change
  const prevPreviewKey = React.useRef('');
  const handleValuesChange = () => {
    const vals = form.getFieldsValue();
    const key = `${vals.planId}|${vals.startDate}|${vals.discountType}|${vals.discountValue}`;
    if (key !== prevPreviewKey.current) {
      prevPreviewKey.current = key;
      refreshPreview();
    }
  };

  const submit = async (values) => {
    setBusy(true); setError('');
    try {
      const r = await api.post('/subscriptions', {
        memberId: member._id, planId: values.planId, startDate: values.startDate,
        discountType: values.discountType, discountValue: values.discountValue || 0, discountReason: values.discountReason,
        payment: { amount: preview?.finalPrice, method: values.method, transferReference: values.transferReference, transferChannel: values.transferChannel },
      });
      onDone(r.data.payment);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={`Sell / renew — ${member.fullName}`} open onCancel={onClose} footer={null} destroyOnHidden width={560}>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit} onValuesChange={handleValuesChange}>
        <Form.Item label="Plan" name="planId" rules={[{ required: true }]}>
          <Select>
            {plans.map((p) => <Select.Option key={p._id} value={p._id}>{p.name} — {p.durationMonths} month(s) · {fmt(p.price)} ETB</Select.Option>)}
          </Select>
        </Form.Item>
        <Form.Item label="Start date" name="startDate">
          <Input type="date" />
        </Form.Item>

        {preview && (
          <Alert type="info" style={{ marginBottom: 12 }}
            title={`${preview.planName} · ${fmtDate(preview.start)} → ${fmtDate(preview.end)}`}
            description={`List ${fmt(preview.listPrice)} · Discount ${fmt(preview.discountAmount)} · Final ${fmt(preview.finalPrice)} ETB${preview.adjustedForRenewal ? ' · Starts day after current end (BR-02)' : ''}`}
          />
        )}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Discount type" name="discountType">
              <Select>
                <Select.Option value="none">None</Select.Option>
                <Select.Option value="percent">Percent (%)</Select.Option>
                <Select.Option value="amount">Fixed ETB</Select.Option>
              </Select>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label={`Discount value ${discountType === 'percent' ? '(%)' : discountType === 'amount' ? '(ETB)' : ''}`} name="discountValue">
              <Input type="number" min={0} step="0.01" disabled={discountType === 'none'} />
            </Form.Item>
          </Col>
        </Row>
        {discountType !== 'none' && (
          <Form.Item label="Discount reason" name="discountReason" rules={[{ required: true, message: 'Required' }]}>
            <Input placeholder="e.g. promotion, loyal customer" />
          </Form.Item>
        )}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Payment method" name="method" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="cash">Cash</Select.Option>
                <Select.Option value="transfer">Transfer</Select.Option>
              </Select>
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Transfer reference" name="transferReference" rules={[{ required: method === 'transfer', message: 'Required for transfer' }]}>
              <Input disabled={method !== 'transfer'} placeholder="TB1234567" />
            </Form.Item>
          </Col>
        </Row>
        {method === 'transfer' && (
          <Form.Item label="Channel (optional)" name="transferChannel">
            <Input placeholder="CBE, Telebirr…" />
          </Form.Item>
        )}
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={busy} disabled={!preview}>Save + print receipt</Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}

function FreezeModal({ sub, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      await api.post(`/subscriptions/${sub._id}/freeze`, { startDate: values.startDate, plannedEndDate: values.plannedEndDate || undefined, reason: values.reason });
      onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title="Freeze subscription" open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Text type="secondary">While frozen, check-in is refused. When the freeze ends, the end date extends by days actually frozen.</Text>
      <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 12 }} initialValues={{ startDate: todayStr() }}>
        <Form.Item label="Start date" name="startDate" rules={[{ required: true }]}><Input type="date" /></Form.Item>
        <Form.Item label="Expected end date (optional)" name="plannedEndDate"><Input type="date" /></Form.Item>
        <Form.Item label="Reason" name="reason" rules={[{ required: true }]}><Input placeholder="travel, illness…" /></Form.Item>
        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={loading}>Freeze</Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}

function CancelModal({ sub, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      await api.post(`/subscriptions/${sub._id}/cancel`, { reason: values.reason, paymentHandling: values.handling });
      onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title="Cancel subscription" open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Text type="secondary">Cancelling {sub?.planName} ({fmtDate(sub?.startDate)} – {fmtDate(sub?.endDate)}). This is audit-logged.</Text>
      <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 12 }}>
        <Form.Item label="Reason" name="reason" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item label="How was the payment handled?" name="handling">
          <Input placeholder="e.g. refunded in cash / kept as credit" />
        </Form.Item>
        <Form.Item>
          <Space>
            <Button danger htmlType="submit" loading={loading}>Cancel subscription</Button>
            <Button onClick={onClose}>Keep it</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}
