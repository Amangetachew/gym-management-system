import React, { useEffect, useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Tag, Space, Row, Col, Alert } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import api, { fmtDate } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const GOAL_LABEL = {
  weight_loss: 'Weight loss', muscle_gain: 'Muscle gain', endurance: 'Endurance',
  strength: 'Strength', rehab: 'Rehab', general_fitness: 'General fitness', other: 'Other',
};

export default function PortalProgress() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  const load = () =>
    api.get('/me/progress')
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  const latest = data?.measurements?.[0];

  const measureCols = [
    { title: 'Date',       dataIndex: 'date',      key: 'date', render: fmtDate },
    { title: 'Weight',     dataIndex: 'weightKg',  key: 'w',   render: (v) => v != null ? `${v} kg` : '—' },
    { title: 'Body fat',   dataIndex: 'bodyFatPct',key: 'bf',  render: (v) => v != null ? `${v}%`   : '—' },
    { title: 'Waist',      dataIndex: 'waistCm',   key: 'wst', render: (v) => v != null ? `${v} cm` : '—' },
    { title: 'Chest',      dataIndex: 'chestCm',   key: 'ch',  render: (v) => v != null ? `${v} cm` : '—' },
    { title: 'Arm',        dataIndex: 'armCm',     key: 'arm', render: (v) => v != null ? `${v} cm` : '—' },
    {
      title: 'Source', dataIndex: 'source', key: 'src',
      render: (s) => (
        <span className="pill" style={s === 'member' ? { background: '#fff3cd', color: '#7a5c00' } : { background: '#e3f2fd', color: '#1565c0' }}>
          {s}
        </span>
      ),
    },
    { title: 'Notes', dataIndex: 'notes', key: 'notes', render: (n) => n || '—' },
  ];

  return (
    <div>
      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="page-date-label" style={{ marginBottom: 4 }}>Tracking</div>
          <h1 className="page-main-title" style={{ margin: 0 }}>MY PROGRESS</h1>
        </div>
        <button
          onClick={() => setAdding(true)}
          style={{
            background: '#c9a84c', border: 'none', color: '#1c1c16',
            borderRadius: 8, padding: '10px 20px', fontWeight: 800,
            fontSize: '0.85rem', cursor: 'pointer',
          }}
        >
          + Log measurement
        </button>
      </div>

      <ErrorBox error={error} />

      {/* Latest snapshot — stat row */}
      {latest && (
        <div className="stat-row" style={{ marginBottom: 20 }}>
          {[
            { label: 'Weight', value: latest.weightKg != null ? `${latest.weightKg} kg` : '—' },
            { label: 'Body fat', value: latest.bodyFatPct != null ? `${latest.bodyFatPct}%` : '—' },
            { label: 'Waist', value: latest.waistCm != null ? `${latest.waistCm} cm` : '—' },
            { label: 'Chest', value: latest.chestCm != null ? `${latest.chestCm} cm` : '—' },
            { label: 'Arm', value: latest.armCm != null ? `${latest.armCm} cm` : '—' },
            { label: 'Recorded', value: fmtDate(latest.date) },
          ].map((s) => (
            <div key={s.label} className="stat-cell">
              <div className="stat-cell-label">{s.label}</div>
              <div className="stat-cell-value" style={{ fontSize: '1.4rem' }}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Goals */}
      {data?.goals?.length > 0 && (
        <div className="dash-card" style={{ marginBottom: 20 }}>
          <div className="dash-card-header">
            <div className="dash-card-title">My Goals</div>
          </div>
          <div style={{ padding: '12px 20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            {data.goals.map((g) => (
              <div key={g._id} style={{ padding: 16, background: '#f9f8f4', borderRadius: 8, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <span className="stat-cell-tag">{GOAL_LABEL[g.goalType] || g.goalType}</span>
                  <span className="pill" style={g.status === 'active' ? { background: '#e8f5e9', color: '#2e7d32' } : { background: '#eee', color: '#666' }}>
                    {g.status}
                  </span>
                </div>
                {g.targetValue && <div style={{ fontSize: '0.85rem', color: 'var(--text)', fontWeight: 700 }}>Target: {g.targetValue}</div>}
                {g.targetDate  && <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>By {fmtDate(g.targetDate)}</div>}
                {g.motivation  && <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 4 }}>{g.motivation}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History table */}
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="dash-card-title">Measurement history</div>
        </div>
        <Table
          dataSource={data?.measurements || []}
          columns={measureCols}
          rowKey="_id"
          size="small"
          loading={!data}
          pagination={{ pageSize: 10 }}
          scroll={{ x: true }}
          locale={{ emptyText: 'No measurements recorded yet.' }}
          style={{ padding: '0 4px' }}
        />
      </div>

      {adding && (
        <AddMeasurementModal
          onClose={() => setAdding(false)}
          onDone={() => { setAdding(false); load(); }}
        />
      )}
    </div>
  );
}

function AddMeasurementModal({ onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      await api.post('/me/progress', { ...v, date: v.date || new Date().toISOString().slice(0, 10) });
      onDone();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title="Log measurement" open onCancel={onClose} footer={null} destroyOnHidden width={480}>
      <Alert type="info" message="Self-logged entries appear in yellow to your trainer." showIcon style={{ marginBottom: 12 }} />
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ date: new Date().toISOString().slice(0, 10) }}>
        <Form.Item label="Date" name="date" rules={[{ required: true }]}>
          <Input type="date" />
        </Form.Item>
        <Row gutter={12}>
          <Col span={12}><Form.Item label="Weight (kg)" name="weightKg"><InputNumber min={0} max={500} step={0.1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item label="Body fat %" name="bodyFatPct"><InputNumber min={0} max={100} step={0.1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item label="Chest (cm)" name="chestCm"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item label="Waist (cm)" name="waistCm"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item label="Hips (cm)" name="hipsCm"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item label="Arm (cm)" name="armCm"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={24}><Form.Item label="Notes" name="notes"><Input.TextArea rows={2} /></Form.Item></Col>
        </Row>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>Save</Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}
