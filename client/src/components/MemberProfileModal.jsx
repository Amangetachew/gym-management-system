import React, { useEffect, useState } from 'react';
import {
  Modal, Card, Button, Form, Input, Select, Space, Table, Tag, Typography,
  Descriptions, Avatar, Row, Col, Alert, Tabs,
} from 'antd';
import {
  EditOutlined, PrinterOutlined, PauseCircleOutlined,
  DollarOutlined, IdcardOutlined, StopOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import api, { fmt, fmtDate, fmtDateTime, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge, ErrorBox } from './ui.jsx';
import { ReceiptSheet, CardSheet, makeQr, printArea } from './Print.jsx';
import MemberFormModal from './MemberFormModal.jsx';

const { Text } = Typography;

/**
 * Full member profile shown as a wide modal — no page navigation needed.
 * Props:
 *   open       — boolean
 *   memberId   — string | null
 *   onClose    — () => void
 *   onChanged  — () => void   called when member data changes (list should refresh)
 */
export default function MemberProfileModal({ open, memberId, onClose, onChanged }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [subModal, setSubModal] = useState(null); // 'sell'|'freeze'|'cancel'|'card'|'receipt'
  const [modalSub, setModalSub] = useState(null);
  const [receiptPayment, setReceiptPayment] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [qr, setQr] = useState('');

  const load = () => {
    if (!memberId) return;
    setError('');
    api.get(`/members/${memberId}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    if (open && memberId) { setData(null); setOk(''); setError(''); load(); }
  }, [open, memberId]);

  useEffect(() => {
    if (subModal === 'card' && data?.member) makeQr(data.member.memberCode).then(setQr);
  }, [subModal, data?.member]);

  const notify = () => { load(); onChanged?.(); };

  const m = data?.member;
  const branch = m?.branchId;
  const openFreeze = data?.freezes?.find((f) => !f.actualEndDate);
  const currentSub = data?.subs?.find((s) =>
    ['active', 'expiring_soon', 'scheduled', 'frozen'].includes(s.status)
  ) || (data?.subs?.length ? data.subs[0] : null);

  // ── sub-tables ──────────────────────────────────────────────────────────
  const subColumns = [
    { title: 'Plan', dataIndex: 'planName', key: 'plan' },
    { title: 'Start', dataIndex: 'startDate', key: 'start', render: fmtDate },
    { title: 'End', dataIndex: 'endDate', key: 'end', render: fmtDate },
    { title: 'Status', dataIndex: 'status', key: 'status', render: (s) => <StatusBadge status={s} /> },
    { title: 'List', dataIndex: 'listPrice', key: 'list', render: (p) => `${fmt(p)} ETB` },
    { title: 'Discount', dataIndex: 'discountAmount', key: 'disc', render: (d) => `${fmt(d)} ETB` },
    { title: 'Final', dataIndex: 'finalPrice', key: 'final', render: (p) => <strong>{fmt(p)} ETB</strong> },
    {
      title: '', key: 'act',
      render: (_, s) => s.status !== 'cancelled' && s.status !== 'expired'
        ? <Button size="small" danger onClick={() => { setModalSub(s); setSubModal('cancel'); }}>Cancel</Button>
        : null,
    },
  ];

  const payColumns = [
    { title: 'Receipt', dataIndex: 'receiptNo', key: 'r', render: (n) => n || '—' },
    { title: 'Date', dataIndex: 'paidAt', key: 'd', render: fmtDateTime },
    {
      title: 'Amount', dataIndex: 'amount', key: 'a',
      render: (a, p) => <span style={p.voided ? { textDecoration: 'line-through', color: '#999' } : {}}>{fmt(a)} ETB</span>,
    },
    { title: 'Method', dataIndex: 'method', key: 'm', render: (v) => <Tag>{v}</Tag> },
    {
      title: '', key: 'act',
      render: (_, p) => (
        <Button size="small" icon={<PrinterOutlined />}
          onClick={() => { setReceiptPayment(p); setSubModal('receipt'); }}>
          Receipt
        </Button>
      ),
    },
  ];

  const attColumns = [
    { title: 'When', dataIndex: 'scannedAt', key: 'w', render: fmtDateTime },
    {
      title: 'Result', dataIndex: 'result', key: 'r',
      render: (r) => (
        <Tag color={r === 'allowed' || r === 'exception' ? 'success' : r === 'duplicate' ? 'warning' : 'error'}>
          {r}
        </Tag>
      ),
    },
    { title: 'Reason', dataIndex: 'reason', key: 'rs', render: (v) => v || '—' },
  ];

  const tabItems = !data ? [] : [
    {
      key: 'subs', label: 'Subscriptions',
      children: (
        <>
          {openFreeze && (
            <Alert type="info" style={{ marginBottom: 12 }}
              title={`❄ Frozen since ${fmtDate(openFreeze.startDate)}${openFreeze.plannedEndDate ? ` until ${fmtDate(openFreeze.plannedEndDate)}` : ''} — ${openFreeze.reason}.`}
              action={
                <Button size="small" onClick={async () => {
                  try { await api.post(`/freezes/${openFreeze._id}/end`); setOk('Freeze ended.'); notify(); }
                  catch (e) { setError(e.message); }
                }}>End freeze now</Button>
              }
            />
          )}
          <Table dataSource={data.subs} columns={subColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />
          {data.freezes.length > 0 && (
            <Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              Freeze history: {data.freezes.map((f) =>
                `${fmtDate(f.startDate)}${f.actualEndDate ? `–${fmtDate(f.actualEndDate)}` : ' (open)'} (${f.daysApplied || 0}d)`
              ).join('; ')}
            </Text>
          )}
        </>
      ),
    },
    {
      key: 'payments', label: 'Payments',
      children: <Table dataSource={data.payments} columns={payColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />,
    },
    {
      key: 'attendance', label: 'Attendance',
      children: <Table dataSource={data.attendance.slice(0, 30)} columns={attColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={false} />,
    },
  ];

  // ── render ───────────────────────────────────────────────────────────────
  return (
    <>
      <Modal
        open={open}
        onCancel={onClose}
        footer={null}
        width={900}
        destroyOnHidden
        title="Member profile"
        styles={{ body: { maxHeight: '80vh', overflowY: 'auto', padding: '12px 24px' } }}
      >
        {error && !m && <ErrorBox error={error} />}
        {!m && !error && <Text type="secondary">Loading…</Text>}
        {ok && <Alert type="success" title={ok} showIcon style={{ marginBottom: 12 }} closable onClose={() => setOk('')} />}
        {error && m && <ErrorBox error={error} />}

        {m && (
          <>
            {/* Header */}
            <Row gutter={[16, 12]} align="middle" wrap style={{ marginBottom: 16 }}>
              <Col flex="none">
                <Avatar
                  size={72}
                  src={m.photoUrl ? `/api/files/${m.photoUrl.split('/').pop()}` : undefined}
                  style={{ background: '#0f6b5c', fontSize: 28, borderRadius: 10 }}
                >
                  {!m.photoUrl && m.fullName?.[0]?.toUpperCase()}
                </Avatar>
              </Col>
              <Col flex="1">
                <Text strong style={{ fontSize: 18 }}>{m.fullName}</Text>
                <div style={{ marginTop: 4 }}>
                  <Space wrap size={4}>
                    <Tag>{m.memberCode}</Tag>
                    <Text>{m.phone}</Text>
                    <Text type="secondary">ID: {m.idNumber}</Text>
                  </Space>
                </div>
                <div style={{ marginTop: 6 }}>
                  <StatusBadge status={m.currentStatus} />
                  {m.membershipEndDate && (
                    <Text type="secondary" style={{ marginLeft: 8 }}>ends {fmtDate(m.membershipEndDate)}</Text>
                  )}
                  {!m.active && <Tag color="error" style={{ marginLeft: 8 }}>DEACTIVATED</Tag>}
                </div>
                <Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
                  {branch?.name} · joined {fmtDate(m.joinDate)}
                  {m.emergencyName ? ` · emergency: ${m.emergencyName} ${m.emergencyPhone}` : ''}
                </Text>
                {m.notes && <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>Notes: {m.notes}</Text>}
              </Col>
              <Col flex="none">
                <Space wrap size={6}>
                  <Button type="primary" icon={<DollarOutlined />} onClick={() => setSubModal('sell')}>
                    {currentSub && ['active', 'expiring_soon', 'scheduled'].includes(currentSub.status) ? 'Renew' : 'Sell subscription'}
                  </Button>
                  {['active', 'expiring_soon'].includes(m.currentStatus) && !openFreeze && (
                    <Button icon={<PauseCircleOutlined />} onClick={() => { setModalSub(currentSub); setSubModal('freeze'); }}>
                      Freeze
                    </Button>
                  )}
                  <Button icon={<IdcardOutlined />} onClick={() => setSubModal('card')}>Card</Button>
                  <Button icon={<EditOutlined />} onClick={() => setEditOpen(true)}>Edit</Button>
                </Space>
                <Space style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap' }} size={6}>
                  {m.active ? (
                    <Button size="small" danger icon={<StopOutlined />} onClick={async () => {
                      try { await api.post(`/members/${m._id}/deactivate`); setOk('Member deactivated.'); notify(); }
                      catch (e) { setError(e.message); }
                    }}>Deactivate</Button>
                  ) : (
                    <Button size="small" icon={<CheckCircleOutlined />} onClick={async () => {
                      try { await api.post(`/members/${m._id}/activate`); setOk('Member reactivated.'); notify(); }
                      catch (e) { setError(e.message); }
                    }}>Reactivate</Button>
                  )}
                  <Button size="small" onClick={async () => {
                    try { await api.post(`/members/${m._id}/card/reprint`); setSubModal('card'); }
                    catch (e) { setError(e.message); }
                  }}>Reprint card</Button>
                </Space>
              </Col>
            </Row>

            {/* Tabs */}
            <Tabs items={tabItems} size="small" />
          </>
        )}
      </Modal>

      {/* Sub-modals */}
      {subModal === 'sell' && m && (
        <SellModal member={m} branch={branch} user={user}
          onClose={() => setSubModal(null)}
          onDone={(payment) => {
            setSubModal(null); notify();
            if (payment) { setReceiptPayment(payment); setSubModal('receipt'); }
          }}
        />
      )}
      {subModal === 'freeze' && modalSub && (
        <FreezeModal sub={modalSub} onClose={() => setSubModal(null)} onDone={() => { setSubModal(null); notify(); }} />
      )}
      {subModal === 'cancel' && modalSub && (
        <CancelModal sub={modalSub} onClose={() => setSubModal(null)} onDone={() => { setSubModal(null); notify(); }} />
      )}
      {subModal === 'card' && m && (
        <Modal title="Membership card" open onCancel={() => setSubModal(null)}
          footer={
            <Space>
              <Button type="primary" icon={<PrinterOutlined />} onClick={() => printArea('card-sheet')}>Print card</Button>
              <Button onClick={() => setSubModal(null)}>Close</Button>
            </Space>
          }>
          <CardSheet member={m} branch={branch} qrDataUrl={qr} />
        </Modal>
      )}
      {subModal === 'receipt' && receiptPayment && m && (
        <Modal title="Receipt" open onCancel={() => setSubModal(null)}
          footer={
            <Space>
              <Button type="primary" icon={<PrinterOutlined />} onClick={() => printArea('receipt-sheet')}>Print</Button>
              <Button onClick={() => setSubModal(null)}>Close</Button>
            </Space>
          }>
          <ReceiptSheet payment={receiptPayment} member={m} branch={branch} />
        </Modal>
      )}

      <MemberFormModal
        open={editOpen}
        memberId={memberId}
        onClose={() => setEditOpen(false)}
        onDone={() => { setEditOpen(false); notify(); }}
      />
    </>
  );
}

// ── SellModal ────────────────────────────────────────────────────────────────
function SellModal({ member, branch, user, onClose, onDone }) {
  const [form] = Form.useForm();
  const [plans, setPlans] = useState([]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const discountType = Form.useWatch('discountType', form) || 'none';
  const method = Form.useWatch('method', form) || 'cash';

  useEffect(() => {
    api.get('/plans', { params: { branchId: branch._id } }).then((r) => {
      setPlans(r.data.plans);
      if (r.data.plans[0]) form.setFieldValue('planId', r.data.plans[0]._id);
    }).catch((e) => setError(e.message));
    form.setFieldsValue({ startDate: todayStr(), discountType: 'none', method: 'cash' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prevKey = React.useRef('');
  const refreshPreview = async () => {
    const v = form.getFieldsValue();
    if (!v.planId) return;
    const key = `${v.planId}|${v.startDate}|${v.discountType}|${v.discountValue}`;
    if (key === prevKey.current) return;
    prevKey.current = key;
    try {
      const r = await api.get('/subscriptions/preview', {
        params: { memberId: member._id, planId: v.planId, startDate: v.startDate, discountType: v.discountType, discountValue: v.discountValue },
      });
      setPreview(r.data);
    } catch { setPreview(null); }
  };

  const submit = async (values) => {
    setBusy(true); setError('');
    try {
      const r = await api.post('/subscriptions', {
        memberId: member._id, planId: values.planId, startDate: values.startDate,
        discountType: values.discountType, discountValue: values.discountValue || 0,
        discountReason: values.discountReason,
        payment: { amount: preview?.finalPrice, method: values.method, transferReference: values.transferReference, transferChannel: values.transferChannel },
      });
      onDone(r.data.payment);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={`Sell / renew — ${member.fullName}`} open onCancel={onClose} footer={null} destroyOnHidden width={560}>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit} onValuesChange={refreshPreview}>
        <Form.Item label="Plan" name="planId" rules={[{ required: true }]}>
          <Select>
            {plans.map((p) => (
              <Select.Option key={p._id} value={p._id}>
                {p.name} — {p.durationMonths} month(s) · {fmt(p.price)} ETB
              </Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item label="Start date" name="startDate"><Input type="date" /></Form.Item>
        {preview && (
          <Alert type="info" style={{ marginBottom: 12 }}
            title={`${preview.planName} · ${fmtDate(preview.start)} → ${fmtDate(preview.end)}`}
            description={`List ${fmt(preview.listPrice)} · Discount ${fmt(preview.discountAmount)} · Final ${fmt(preview.finalPrice)} ETB${preview.adjustedForRenewal ? ' · Starts day after current end' : ''}`}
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
            <Form.Item label="Transfer reference" name="transferReference"
              rules={[{ required: method === 'transfer', message: 'Required for transfer' }]}>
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

// ── FreezeModal ──────────────────────────────────────────────────────────────
function FreezeModal({ sub, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      await api.post(`/subscriptions/${sub._id}/freeze`, {
        startDate: values.startDate, plannedEndDate: values.plannedEndDate || undefined, reason: values.reason,
      });
      onDone();
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  };
  return (
    <Modal title="Freeze subscription" open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      <Text type="secondary">While frozen, check-in is refused. End date extends by days actually frozen.</Text>
      <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 12 }} initialValues={{ startDate: todayStr() }}>
        <Form.Item label="Start date" name="startDate" rules={[{ required: true }]}><Input type="date" /></Form.Item>
        <Form.Item label="Expected end date (optional)" name="plannedEndDate"><Input type="date" /></Form.Item>
        <Form.Item label="Reason" name="reason" rules={[{ required: true }]}><Input placeholder="travel, illness…" /></Form.Item>
        <Form.Item><Space><Button type="primary" htmlType="submit" loading={loading}>Freeze</Button><Button onClick={onClose}>Cancel</Button></Space></Form.Item>
      </Form>
    </Modal>
  );
}

// ── CancelModal ──────────────────────────────────────────────────────────────
function CancelModal({ sub, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      await api.post(`/subscriptions/${sub._id}/cancel`, { reason: values.reason, paymentHandling: values.handling });
      onDone();
    } catch (err) { setError(err.message); } finally { setLoading(false); }
  };
  return (
    <Modal title="Cancel subscription" open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      <Text type="secondary">Cancelling {sub?.planName} ({fmtDate(sub?.startDate)} – {fmtDate(sub?.endDate)}). Audit-logged.</Text>
      <Form form={form} layout="vertical" onFinish={submit} style={{ marginTop: 12 }}>
        <Form.Item label="Reason" name="reason" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item label="Payment handling (optional)" name="handling"><Input placeholder="e.g. refunded in cash" /></Form.Item>
        <Form.Item><Space><Button danger htmlType="submit" loading={loading}>Cancel subscription</Button><Button onClick={onClose}>Keep it</Button></Space></Form.Item>
      </Form>
    </Modal>
  );
}
