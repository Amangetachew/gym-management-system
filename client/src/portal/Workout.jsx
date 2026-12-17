import React, { useEffect, useState } from 'react';
import { Card, Button, Table, Tag, Typography, Alert, Collapse, Checkbox, InputNumber, Input, Space, Modal, Form } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import api, { fmtDate } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;
const { Panel } = Collapse;

export default function PortalWorkout() {
  const [today, setToday] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [logModal, setLogModal] = useState(null); // exercise snapshot object
  const [loggedIds, setLoggedIds] = useState(new Set());

  const load = async () => {
    try {
      const [t, h] = await Promise.all([
        api.get('/me/workout/today'),
        api.get('/me/workout/history'),
      ]);
      setToday(t.data);
      setHistory(h.data.plans || []);
      const ids = new Set((t.data.logs || []).map((l) => String(l.planExerciseId)));
      setLoggedIds(ids);
    } catch (e) { setError(e.message); }
  };

  useEffect(() => { load(); }, []);

  if (!today && !error) return <Text type="secondary">Loading…</Text>;

  return (
    <div>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Training</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY WORKOUT</h1>
      <ErrorBox error={error} />

      {/* Today's workout */}
      {today?.day ? (
        <Card title={`Today: Day ${today.day.dayNumber}${today.day.title ? ' — ' + today.day.title : ''}`}
          style={{ marginBottom: 20 }}
          extra={<Text type="secondary">{today.plan?.name}</Text>}>
          {today.day.isRest ? (
            <Alert type="info" title="Rest day! Take it easy today." showIcon />
          ) : (
            <div>
              {today.day.exercises?.map((ex) => {
                const done = loggedIds.has(String(ex._id));
                return (
                  <div key={ex._id} style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
                    borderBottom: '1px solid #f0eeff', opacity: done ? 0.6 : 1,
                  }}>
                    {ex.mediaUrl && (
                      <img src={ex.mediaUrl} alt={ex.exerciseName}
                        style={{ width: 52, height: 52, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1 }}>
                      <Text strong>{ex.exerciseName}</Text>
                      <div>
                        <Tag>{ex.sets} sets</Tag>
                        <Tag>{ex.reps} reps</Tag>
                        {ex.restSeconds > 0 && <Tag>{ex.restSeconds}s rest</Tag>}
                        {ex.weight && <Tag color="purple">{ex.weight}</Tag>}
                      </div>
                      {ex.notes && <Text type="secondary" style={{ fontSize: 12 }}>{ex.notes}</Text>}
                    </div>
                    <Button
                      type={done ? 'default' : 'primary'}
                      size="small"
                      icon={done ? <CheckOutlined /> : null}
                      onClick={() => !done && setLogModal({ ex, planId: today.plan._id })}
                    >
                      {done ? 'Done' : 'Log'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <Alert type="info" title="No active workout plan. Ask your trainer to assign one." showIcon style={{ marginBottom: 16 }} />
      )}

      {/* History */}
      {history.length > 0 && (
        <Card title="Plan history">
          <Table size="small" dataSource={history} rowKey="_id" pagination={false}
            columns={[
              { title: 'Plan', dataIndex: 'name' },
              { title: 'Goal', dataIndex: 'goal' },
              { title: 'Start', dataIndex: 'startDate', render: fmtDate },
              { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={s === 'active' ? 'green' : 'default'}>{s}</Tag> },
              { title: 'Completion', dataIndex: 'completionPct', render: (p) => `${p}%` },
            ]}
          />
        </Card>
      )}

      {logModal && (
        <LogModal
          exercise={logModal.ex}
          planId={logModal.planId}
          onClose={() => setLogModal(null)}
          onDone={() => { setLogModal(null); load(); }}
        />
      )}
    </div>
  );
}

function LogModal({ exercise, planId, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      await api.post('/me/workout/logs', {
        memberPlanId: planId,
        snapshotExerciseId: exercise._id,
        date: new Date().toISOString().slice(0, 10),
        setsDone: v.setsDone,
        repsDone: String(v.repsDone || ''),
        weightUsed: String(v.weightUsed || ''),
        notes: v.notes || '',
      });
      onDone();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={`Log: ${exercise.exerciseName}`} open onCancel={onClose} footer={null} destroyOnHidden>
      <ErrorBox error={error} />
      <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
        Planned: {exercise.sets} sets × {exercise.reps} reps
        {exercise.weight ? ` @ ${exercise.weight}` : ''}
      </Text>
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ setsDone: exercise.sets, repsDone: exercise.reps, weightUsed: exercise.weight }}>
        <Space style={{ display: 'flex', gap: 12 }}>
          <Form.Item label="Sets done" name="setsDone" style={{ flex: 1 }}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Reps done" name="repsDone" style={{ flex: 1 }}>
            <Input placeholder="10, 8-10…" />
          </Form.Item>
          <Form.Item label="Weight used" name="weightUsed" style={{ flex: 1 }}>
            <Input placeholder="60 kg…" />
          </Form.Item>
        </Space>
        <Form.Item label="Notes" name="notes">
          <Input placeholder="How did it feel?" />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>Save</Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}
