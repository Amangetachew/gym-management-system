import React, { useEffect, useState } from 'react';
import {
  Card, Button, Modal, Form, Input, Select, Space, Tag, Typography,
  Table, Tabs, Row, Col, Popconfirm, Collapse, InputNumber,
  Alert, Badge, Divider,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, EditOutlined, CopyOutlined,
  BookOutlined, AppstoreOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import api from '../../api.js';
import { fmtDate } from '../../api.js';
import { ErrorBox } from '../../components/ui.jsx';

const { Title, Text } = Typography;
const { TextArea } = Input;
const { Panel } = Collapse;

const GOAL_OPTS = [
  { value: 'weight_loss', label: 'Weight loss' },
  { value: 'muscle_gain', label: 'Muscle gain' },
  { value: 'strength', label: 'Strength' },
  { value: 'endurance', label: 'Endurance' },
  { value: 'rehab', label: 'Rehab' },
  { value: 'general_fitness', label: 'General fitness' },
  { value: 'other', label: 'Other' },
];

const GOAL_COLOR = {
  weight_loss: 'orange', muscle_gain: 'purple', strength: 'red',
  endurance: 'cyan', rehab: 'green', general_fitness: 'blue', other: 'default',
};

export default function TrainerPlans() {
  const [tab, setTab] = useState('my');
  return (
    <div>
      <Title level={3} style={{ marginBottom: 16 }}>Workout Plans</Title>
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: 'my',       label: <span><BookOutlined /> My plans</span>,        children: <MyPlans /> },
          { key: 'assigned', label: <span><UnorderedListOutlined /> Assigned</span>, children: <AssignedPlans /> },
          { key: 'library',  label: <span><AppstoreOutlined /> Exercise library</span>, children: <ExerciseLibrary /> },
        ]}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MY PLANS
═══════════════════════════════════════════════════════════ */
function MyPlans() {
  const [plans, setPlans]   = useState([]);
  const [error, setError]   = useState('');
  const [creating, setCreating] = useState(false);
  const [building, setBuilding] = useState(null); // plan being built
  const [loading, setLoading]   = useState(false);

  const load = () => {
    setLoading(true);
    api.get('/trainer/plans', { params: { isTemplate: false } })
      .then((r) => { setPlans(r.data.plans); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const duplicate = async (id) => {
    try { await api.post(`/trainer/plans/${id}/duplicate`); load(); }
    catch (e) { setError(e.message); }
  };

  const saveTemplate = async (id) => {
    try { await api.post(`/trainer/plans/${id}/template`); load(); }
    catch (e) { setError(e.message); }
  };

  const remove = async (id) => {
    try { await api.delete(`/trainer/plans/${id}`); load(); }
    catch (e) { setError(e.message); }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          New plan
        </Button>
      </div>
      <ErrorBox error={error} />
      <Row gutter={[16, 16]}>
        {plans.map((p) => (
          <Col xs={24} sm={12} lg={8} key={p._id}>
            <Card
              className="kpi-card"
              title={<Space><Tag color={GOAL_COLOR[p.goal]}>{p.goal.replace('_', ' ')}</Tag><Text strong>{p.name}</Text></Space>}
              extra={<Tag>{p.level}</Tag>}
              actions={[
                <Button size="small" type="link" icon={<EditOutlined />} onClick={() => setBuilding(p)}>Build</Button>,
                <Button size="small" type="link" icon={<CopyOutlined />} onClick={() => duplicate(p._id)}>Clone</Button>,
                <Popconfirm title="Delete plan?" onConfirm={() => remove(p._id)} okButtonProps={{ danger: true }}>
                  <Button size="small" type="link" danger icon={<DeleteOutlined />}>Delete</Button>
                </Popconfirm>,
              ]}
            >
              <Text type="secondary">{p.durationWeeks} weeks · {p.daysPerWeek}×/week</Text>
              {p.description && <div style={{ marginTop: 6, fontSize: 12, color: '#888' }}>{p.description}</div>}
              {p.isTemplate && <Tag color="gold" style={{ marginTop: 6 }}>Template</Tag>}
            </Card>
          </Col>
        ))}
        {!loading && plans.length === 0 && (
          <Col span={24}><Text type="secondary">No plans yet. Create your first one.</Text></Col>
        )}
      </Row>

      {creating && (
        <PlanHeaderModal
          onClose={() => setCreating(false)}
          onDone={(plan) => { setCreating(false); load(); setBuilding(plan); }}
        />
      )}
      {building && (
        <PlanBuilderModal
          plan={building}
          onClose={() => { setBuilding(null); load(); }}
        />
      )}
    </div>
  );
}

/* ── Plan header modal ── */
function PlanHeaderModal({ plan, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const editing = !!plan;

  useEffect(() => {
    if (editing) form.setFieldsValue(plan);
    else form.setFieldsValue({ level: 'beginner', goal: 'general_fitness', durationWeeks: 4, daysPerWeek: 3 });
  }, [plan]);

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      const r = editing
        ? await api.put(`/trainer/plans/${plan._id}`, v)
        : await api.post('/trainer/plans', v);
      onDone(r.data.plan);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={editing ? 'Edit plan' : 'New workout plan'} open onCancel={onClose} footer={null} destroyOnClose width={520}>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Plan name" name="name" rules={[{ required: true }]}><Input /></Form.Item>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Goal" name="goal">
              <Select options={GOAL_OPTS} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Level" name="level">
              <Select>
                <Select.Option value="beginner">Beginner</Select.Option>
                <Select.Option value="intermediate">Intermediate</Select.Option>
                <Select.Option value="advanced">Advanced</Select.Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Duration (weeks)" name="durationWeeks"><InputNumber min={1} max={52} style={{ width: '100%' }} /></Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Days per week" name="daysPerWeek"><InputNumber min={1} max={7} style={{ width: '100%' }} /></Form.Item>
          </Col>
        </Row>
        <Form.Item label="Description" name="description"><TextArea rows={2} /></Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>{editing ? 'Save' : 'Create & build'}</Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}

/* ── Plan builder modal (days + exercises) ── */
function PlanBuilderModal({ plan, onClose }) {
  const [fullPlan, setFullPlan] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [error, setError] = useState('');
  const [addingDay, setAddingDay] = useState(false);
  const [addingEx, setAddingEx] = useState(null); // dayId
  const [assigning, setAssigning] = useState(false);

  const load = () =>
    api.get(`/trainer/plans/${plan._id}`)
      .then((r) => setFullPlan(r.data.plan))
      .catch((e) => setError(e.message));

  useEffect(() => {
    load();
    api.get('/trainer/exercises').then((r) => setExercises(r.data.exercises || [])).catch(() => {});
  }, [plan._id]);

  const addDay = async (v) => {
    try {
      await api.post(`/trainer/plans/${plan._id}/days`, {
        dayNumber: (fullPlan?.days?.length || 0) + 1,
        title: v.title,
        isRest: v.isRest === 'true',
      });
      setAddingDay(false); load();
    } catch (e) { setError(e.message); }
  };

  const removeDay = async (dayId) => {
    try { await api.delete(`/trainer/plans/${plan._id}/days/${dayId}`); load(); }
    catch (e) { setError(e.message); }
  };

  const removeEx = async (dayId, exId) => {
    try { await api.delete(`/trainer/plans/${plan._id}/days/${dayId}/exercises/${exId}`); load(); }
    catch (e) { setError(e.message); }
  };

  return (
    <Modal
      title={`Build: ${plan.name}`} open onCancel={onClose} footer={null}
      width={820} destroyOnClose
      styles={{ body: { maxHeight: '80vh', overflowY: 'auto', padding: '12px 24px' } }}
    >
      <ErrorBox error={error} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <Button icon={<PlusOutlined />} onClick={() => setAddingDay(true)}>Add day</Button>
        <Button icon={<UnorderedListOutlined />} onClick={() => setAssigning(true)}>Assign to member</Button>
      </div>

      {!fullPlan && <Text type="secondary">Loading…</Text>}
      {fullPlan && (
        <Collapse accordion>
          {fullPlan.days.map((day) => (
            <Panel
              key={day._id}
              header={
                <Space>
                  <Text strong>Day {day.dayNumber}: {day.title || (day.isRest ? 'Rest' : 'Training')}</Text>
                  {day.isRest && <Tag>Rest</Tag>}
                  <Badge count={day.exercises?.length || 0} color="#6c47ff" />
                </Space>
              }
              extra={
                <Popconfirm title="Remove day?" onConfirm={(e) => { e.stopPropagation(); removeDay(day._id); }} okButtonProps={{ danger: true }}>
                  <DeleteOutlined style={{ color: '#ff4d4f' }} onClick={(e) => e.stopPropagation()} />
                </Popconfirm>
              }
            >
              {!day.isRest && (
                <>
                  <Table
                    size="small"
                    dataSource={day.exercises || []}
                    rowKey="_id"
                    pagination={false}
                    columns={[
                      { title: '#', dataIndex: 'orderIndex', render: (_, __, i) => i + 1, width: 32 },
                      { title: 'Exercise', render: (_, e) => <strong>{e.exerciseId?.name || '—'}</strong> },
                      { title: 'Sets', dataIndex: 'sets', width: 50 },
                      { title: 'Reps', dataIndex: 'reps', width: 70 },
                      { title: 'Rest (s)', dataIndex: 'restSeconds', width: 70 },
                      { title: 'Notes', dataIndex: 'notes', render: (n) => n || '—' },
                      {
                        title: '', key: 'del', width: 40,
                        render: (_, e) => (
                          <Popconfirm title="Remove exercise?" onConfirm={() => removeEx(day._id, e._id)} okButtonProps={{ danger: true }}>
                            <DeleteOutlined style={{ color: '#ff4d4f', cursor: 'pointer' }} />
                          </Popconfirm>
                        ),
                      },
                    ]}
                    footer={() => (
                      <Button size="small" icon={<PlusOutlined />} onClick={() => setAddingEx(day._id)}>
                        Add exercise
                      </Button>
                    )}
                  />
                </>
              )}
              {day.isRest && <Text type="secondary">Rest day — no exercises.</Text>}
            </Panel>
          ))}
        </Collapse>
      )}

      {/* Add day modal */}
      {addingDay && (
        <Modal title="Add day" open onCancel={() => setAddingDay(false)} footer={null} destroyOnClose>
          <Form layout="vertical" onFinish={addDay}>
            <Form.Item label="Title (optional)" name="title"><Input placeholder="Push day, Legs, etc." /></Form.Item>
            <Form.Item label="Rest day?" name="isRest" initialValue="false">
              <Select><Select.Option value="false">Training day</Select.Option><Select.Option value="true">Rest day</Select.Option></Select>
            </Form.Item>
            <Space><Button type="primary" htmlType="submit">Add</Button><Button onClick={() => setAddingDay(false)}>Cancel</Button></Space>
          </Form>
        </Modal>
      )}

      {/* Add exercise modal */}
      {addingEx && (
        <AddExerciseModal
          dayId={addingEx}
          planId={plan._id}
          exercises={exercises}
          onClose={() => setAddingEx(null)}
          onDone={() => { setAddingEx(null); load(); }}
        />
      )}

      {/* Assign plan modal */}
      {assigning && (
        <AssignPlanModal
          planId={plan._id}
          onClose={() => setAssigning(false)}
          onDone={() => setAssigning(false)}
        />
      )}
    </Modal>
  );
}

function AddExerciseModal({ dayId, planId, exercises, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const submit = async (v) => {
    setLoading(true);
    try {
      await api.post(`/trainer/plans/${planId}/days/${dayId}/exercises`, v);
      onDone();
    } catch (e) { form.setFields([{ name: 'exerciseId', errors: [e.message] }]); }
    finally { setLoading(false); }
  };
  return (
    <Modal title="Add exercise" open onCancel={onClose} footer={null} destroyOnClose>
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ sets: 3, reps: '10', restSeconds: 60 }}>
        <Form.Item label="Exercise" name="exerciseId" rules={[{ required: true }]}>
          <Select showSearch placeholder="Search exercise…"
            filterOption={(v, o) => o.label.toLowerCase().includes(v.toLowerCase())}
            options={exercises.map((e) => ({ value: e._id, label: `${e.name} (${e.category})` }))}
          />
        </Form.Item>
        <Row gutter={12}>
          <Col span={8}><Form.Item label="Sets" name="sets"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={8}><Form.Item label="Reps" name="reps"><Input placeholder="10, 8-12, 30s" /></Form.Item></Col>
          <Col span={8}><Form.Item label="Rest (sec)" name="restSeconds"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}><Form.Item label="Weight/load" name="weight"><Input placeholder="60 kg, 70% 1RM" /></Form.Item></Col>
          <Col span={12}><Form.Item label="Group (superset)" name="groupId"><Input placeholder="A, B, circuit1…" /></Form.Item></Col>
        </Row>
        <Form.Item label="Notes" name="notes"><Input /></Form.Item>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Add</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}

function AssignPlanModal({ planId, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [myMembers, setMyMembers] = useState([]);
  useEffect(() => {
    api.get('/trainer/members').then((r) => setMyMembers(r.data.members || [])).catch(() => {});
  }, []);
  const submit = async (v) => {
    setLoading(true); setError('');
    try { await api.post(`/trainer/plans/${planId}/assign`, v); onDone(); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  return (
    <Modal title="Assign plan to member" open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ startDate: new Date().toISOString().slice(0, 10) }}>
        <Form.Item label="Member" name="memberId" rules={[{ required: true }]}>
          <Select showSearch options={myMembers.map((m) => ({ value: m._id, label: m.fullName }))}
            filterOption={(v, o) => o.label.toLowerCase().includes(v.toLowerCase())} />
        </Form.Item>
        <Row gutter={12}>
          <Col span={12}><Form.Item label="Start date" name="startDate" rules={[{ required: true }]}><Input type="date" /></Form.Item></Col>
          <Col span={12}><Form.Item label="End date (optional)" name="endDate"><Input type="date" /></Form.Item></Col>
        </Row>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Assign</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}

/* ═══════════════════════════════════════════════════════════
   ASSIGNED PLANS
═══════════════════════════════════════════════════════════ */
function AssignedPlans() {
  const [memberPlans, setMemberPlans] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/trainer/plans/assigned')
      .then((r) => setMemberPlans(r.data.memberPlans || []))
      .catch((e) => setError(e.message));
  }, []);

  const columns = [
    { title: 'Member', render: (_, p) => p.memberId?.fullName || '—' },
    { title: 'Plan', render: (_, p) => p.planId?.name || '—' },
    { title: 'Goal', render: (_, p) => p.planId?.goal ? <Tag color={GOAL_COLOR[p.planId.goal]}>{p.planId.goal.replace('_', ' ')}</Tag> : '—' },
    { title: 'Start', dataIndex: 'startDate', render: fmtDate },
    { title: 'End', dataIndex: 'endDate', render: (d) => d ? fmtDate(d) : '—' },
    { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={s === 'active' ? 'green' : 'default'}>{s}</Tag> },
  ];

  return (
    <div>
      <ErrorBox error={error} />
      <Table dataSource={memberPlans} columns={columns} rowKey="_id" size="small"
        pagination={{ pageSize: 15 }}
        locale={{ emptyText: 'No plans assigned to members yet.' }}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   EXERCISE LIBRARY
═══════════════════════════════════════════════════════════ */
function ExerciseLibrary() {
  const [exercises, setExercises] = useState([]);
  const [q, setQ]           = useState('');
  const [category, setCategory] = useState('');
  const [equipment, setEquip]   = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing]   = useState(null);

  const load = () => {
    setLoading(true);
    api.get('/trainer/exercises', {
      params: { q: q || undefined, category: category || undefined, equipment: equipment || undefined },
    }).then((r) => { setExercises(r.data.exercises); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [q, category, equipment]);

  const remove = async (id) => {
    try { await api.delete(`/trainer/exercises/${id}`); load(); }
    catch (e) { setError(e.message); }
  };

  const columns = [
    { title: 'Name', dataIndex: 'name', render: (n, e) => <Space><Text strong>{n}</Text>{e.isGlobal && <Tag color="gold">Global</Tag>}</Space> },
    { title: 'Category', dataIndex: 'category', render: (c) => <Tag>{c}</Tag> },
    { title: 'Muscle', dataIndex: 'primaryMuscle', render: (m) => m || '—' },
    { title: 'Equipment', dataIndex: 'equipment', render: (e) => <Tag>{e}</Tag> },
    { title: 'Level', dataIndex: 'difficulty', render: (d) => <Tag color={{ beginner: 'green', intermediate: 'orange', advanced: 'red' }[d]}>{d}</Tag> },
    {
      title: '', key: 'actions', width: 80,
      render: (_, e) => (
        <Space size={4}>
          <Button size="small" icon={<EditOutlined />} onClick={() => setEditing(e)} />
          {!e.isGlobal && (
            <Popconfirm title="Delete exercise?" onConfirm={() => remove(e._id)} okButtonProps={{ danger: true }}>
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
        <Col xs={24} sm={8}><Input prefix={<AppstoreOutlined />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises…" allowClear /></Col>
        <Col xs={12} sm={4}>
          <Select value={category} onChange={setCategory} style={{ width: '100%' }} placeholder="Category" allowClear>
            {['strength','cardio','mobility','stretching','hiit','other'].map((c) => <Select.Option key={c} value={c}>{c}</Select.Option>)}
          </Select>
        </Col>
        <Col xs={12} sm={4}>
          <Select value={equipment} onChange={setEquip} style={{ width: '100%' }} placeholder="Equipment" allowClear>
            {['barbell','dumbbell','machine','cable','bodyweight','resistance_band','kettlebell','other','none'].map((e) => <Select.Option key={e} value={e}>{e}</Select.Option>)}
          </Select>
        </Col>
        <Col xs={24} sm={4}>
          <Button type="primary" icon={<PlusOutlined />} block onClick={() => setCreating(true)}>New exercise</Button>
        </Col>
      </Row>
      <ErrorBox error={error} />
      <Card>
        <Table dataSource={exercises} columns={columns} rowKey="_id" loading={loading}
          size="small" scroll={{ x: true }}
          pagination={{ pageSize: 15, showTotal: (t) => `${t} exercises` }}
        />
      </Card>

      {(creating || editing) && (
        <ExerciseModal
          exercise={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onDone={() => { setCreating(false); setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function ExerciseModal({ exercise, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const editing = !!exercise;

  useEffect(() => { if (editing) form.setFieldsValue(exercise); }, [exercise]);

  const submit = async (v) => {
    setLoading(true); setError('');
    try {
      if (editing) await api.put(`/trainer/exercises/${exercise._id}`, v);
      else await api.post('/trainer/exercises', v);
      onDone();
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title={editing ? 'Edit exercise' : 'New exercise'} open onCancel={onClose} footer={null} destroyOnClose width={560}>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}
        initialValues={{ category: 'strength', equipment: 'none', difficulty: 'beginner' }}>
        <Form.Item label="Name" name="name" rules={[{ required: true }]}><Input /></Form.Item>
        <Row gutter={12}>
          <Col span={8}>
            <Form.Item label="Category" name="category" rules={[{ required: true }]}>
              <Select>
                {['strength','cardio','mobility','stretching','hiit','other'].map((c) => <Select.Option key={c} value={c}>{c}</Select.Option>)}
              </Select>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Equipment" name="equipment">
              <Select>
                {['barbell','dumbbell','machine','cable','bodyweight','resistance_band','kettlebell','other','none'].map((e) => <Select.Option key={e} value={e}>{e}</Select.Option>)}
              </Select>
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Difficulty" name="difficulty">
              <Select>
                <Select.Option value="beginner">Beginner</Select.Option>
                <Select.Option value="intermediate">Intermediate</Select.Option>
                <Select.Option value="advanced">Advanced</Select.Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={12}>
          <Col span={12}><Form.Item label="Primary muscle" name="primaryMuscle"><Input placeholder="Chest, Quads…" /></Form.Item></Col>
          <Col span={12}><Form.Item label="Media URL (image / GIF / YouTube)" name="mediaUrl"><Input /></Form.Item></Col>
        </Row>
        <Form.Item label="Instructions" name="instructions"><TextArea rows={3} /></Form.Item>
        <Form.Item label="Tips & common mistakes" name="tips"><TextArea rows={2} /></Form.Item>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Save</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}
