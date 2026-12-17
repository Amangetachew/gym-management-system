import React, { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, Alert } from 'antd';
import api, { fmtDate } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const STATUS_PILL = {
  active:        { bg: '#2d6a2d', color: '#7fff7f', label: 'Active' },
  expiring_soon: { bg: '#7a5c00', color: '#ffd966', label: 'Expiring soon' },
  frozen:        { bg: '#1565c0', color: '#90caf9', label: 'Frozen' },
  expired:       { bg: '#7f1a1a', color: '#ff8a80', label: 'Expired' },
  none:          { bg: '#444',    color: '#ccc',    label: 'No membership' },
};

export default function PortalMembership() {
  const [data, setData]           = useState(null);
  const [error, setError]         = useState('');
  const [requesting, setRequesting] = useState(null);

  useEffect(() => {
    api.get('/me/membership').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);

  const activeSub = data?.subs?.find((s) => s.status === 'active' || s.status === 'expiring_soon' || s.status === 'frozen');
  const daysLeft  = activeSub ? Math.max(0, Math.ceil((new Date(activeSub.endDate) - Date.now()) / 86400000)) : 0;
  const progress  = activeSub ? Math.min(100, Math.round((daysLeft / 30) * 100)) : 0;
  const st        = STATUS_PILL[data?.member?.currentStatus] || STATUS_PILL.none;

  const subCols = [
    { title: 'Plan',   dataIndex: 'planName',  key: 'plan' },
    { title: 'Start',  dataIndex: 'startDate', key: 'start', render: fmtDate },
    { title: 'End',    dataIndex: 'endDate',   key: 'end',   render: fmtDate },
    {
      title: 'Status', dataIndex: 'status', key: 'status',
      render: (s) => {
        const p = STATUS_PILL[s] || STATUS_PILL.none;
        return <span className="pill" style={{ background: p.bg, color: p.color }}>{p.label}</span>;
      },
    },
  ];

  const freezeCols = [
    { title: 'Start',      dataIndex: 'startDate',      key: 'start',  render: fmtDate },
    { title: 'Planned end',dataIndex: 'plannedEndDate',  key: 'end',    render: (d) => d ? fmtDate(d) : 'Open' },
    { title: 'Actual end', dataIndex: 'actualEndDate',  key: 'actual', render: (d) => d ? fmtDate(d) : '—' },
    { title: 'Days added', dataIndex: 'daysApplied',    key: 'days',   render: (d) => d || 0 },
    { title: 'Reason',     dataIndex: 'reason',         key: 'reason' },
  ];

  return (
    <div>
      {/* Page header */}
      <div className="page-date-label" style={{ marginBottom: 4 }}>Subscription</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY MEMBERSHIP</h1>

      <ErrorBox error={error} />

      {/* Dark membership banner */}
      {data && (
        <div className="membership-banner" style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)' }}>
              Membership
            </span>
            <span style={{ background: st.bg, color: st.color, fontSize: '0.65rem', fontWeight: 700, padding: '2px 10px', borderRadius: 20 }}>
              {st.label}
            </span>
          </div>

          {activeSub ? (
            <>
              <div style={{ fontSize: '2rem', fontWeight: 900, color: '#c9a84c', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 14 }}>
                {activeSub.planName}
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.5)' }}>
                  Expires <strong style={{ color: '#fff' }}>{fmtDate(activeSub.endDate)}</strong>
                </span>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'rgba(255,255,255,0.75)' }}>
                  {daysLeft} days left
                </span>
              </div>
              <div className="gold-progress-bg">
                <div className="gold-progress-fill" style={{ width: `${progress}%` }} />
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
                <button
                  onClick={() => setRequesting('renewal')}
                  style={{ background: '#c9a84c', border: 'none', color: '#1c1c16', borderRadius: 7, padding: '9px 20px', fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Request renewal
                </button>
                <button
                  onClick={() => setRequesting('freeze')}
                  style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: 7, padding: '9px 20px', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Request freeze
                </button>
              </div>
            </>
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.4)', marginTop: 8 }}>
              No active subscription. Contact the gym to renew.
            </div>
          )}
        </div>
      )}

      {/* Subscription history */}
      {data && (
        <div className="dash-card" style={{ marginBottom: 16 }}>
          <div className="dash-card-header">
            <div className="dash-card-title">Subscription history</div>
          </div>
          <Table dataSource={data.subs} columns={subCols} rowKey="_id" size="small" pagination={false} />
        </div>
      )}

      {/* Freeze history */}
      {data?.freezes?.length > 0 && (
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="dash-card-title">Freeze history</div>
          </div>
          <Table dataSource={data.freezes} columns={freezeCols} rowKey="_id" size="small" pagination={false} />
        </div>
      )}

      {requesting && (
        <RequestModal type={requesting} onClose={() => setRequesting(null)} onDone={() => setRequesting(null)} />
      )}
    </div>
  );
}

function RequestModal({ type, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);

  const submit = async (v) => {
    setLoading(true); setError('');
    try { await api.post('/me/requests', { type, payload: v.payload || {}, note: v.note }); setOk(true); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  if (ok) return (
    <Modal title="Request sent" open onCancel={onDone} footer={<Button type="primary" onClick={onDone}>Close</Button>}>
      <Alert type="success" message="Your request has been submitted. The gym will get back to you." showIcon />
    </Modal>
  );

  return (
    <Modal title={type === 'renewal' ? 'Request renewal' : 'Request freeze'} open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        {type === 'freeze' && (
          <>
            <Form.Item label="Requested start date" name={['payload','startDate']}><Input type="date" /></Form.Item>
            <Form.Item label="Requested end date (optional)" name={['payload','plannedEndDate']}><Input type="date" /></Form.Item>
          </>
        )}
        <Form.Item label="Note (optional)" name="note">
          <Input.TextArea rows={3} placeholder="Any additional info for the gym…" />
        </Form.Item>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button type="primary" htmlType="submit" loading={loading}>Submit</Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </Form>
    </Modal>
  );
}
