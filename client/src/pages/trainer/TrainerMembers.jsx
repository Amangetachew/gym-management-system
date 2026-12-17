import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Table, Input, Select, Button, Card, Space, Tag, Typography, Avatar,
  Modal, Form, Tabs, Alert, Descriptions, Row, Col, Badge, Popconfirm,
} from 'antd';
import {
  SearchOutlined, PlusOutlined, UserAddOutlined, DeleteOutlined, EditOutlined,
} from '@ant-design/icons';
import api, { fmtDate, fmtDateTime } from '../../api.js';
import { StatusBadge, ErrorBox } from '../../components/ui.jsx';

const { Title, Text } = Typography;
const { TextArea } = Input;

const GOAL_LABEL = {
  weight_loss: 'Weight loss', muscle_gain: 'Muscle gain', endurance: 'Endurance',
  strength: 'Strength', rehab: 'Rehab', general_fitness: 'General fitness', other: 'Other',
};

const NOTE_TAG_COLOR = {
  general: 'default', injury: 'red', motivation: 'green',
  nutrition: 'orange', progress: 'blue', other: 'default',
};

export default function TrainerMembers() {
  const { id: routeMemberId } = useParams();
  const [members, setMembers]     = useState([]);
  const [q, setQ]                 = useState('');
  const [status, setStatus]       = useState('all');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [profileId, setProfileId] = useState(routeMemberId || null);
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (routeMemberId) setProfileId(routeMemberId);
  }, [routeMemberId]);

  const load = () => {
    setLoading(true);
    api.get('/trainer/members', { params: { q: q || undefined, status: status !== 'all' ? status : undefined } })
      .then((r) => { setMembers(r.data.members || []); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, status]);

  const unassign = async (memberId) => {
    try { await api.delete(`/trainer/members/${memberId}/unassign`); load(); }
    catch (e) { setError(e.message); }
  };

  const columns = [
    {
      title: '', dataIndex: 'photoUrl', key: 'photo', width: 48,
      render: (url, m) => url
        ? <Avatar src={`/api/files/${url.split('/').pop()}`} />
        : <Avatar style={{ background: '#14130f', color: '#d4ad4a', fontWeight: 700 }}>{(m.fullName || '?')[0].toUpperCase()}</Avatar>,
    },
    {
      title: 'Name', dataIndex: 'fullName', key: 'name',
      render: (name, m) => (
        <span className="link" style={{ cursor: 'pointer' }} onClick={() => setProfileId(m._id)}>
          {name}
        </span>
      ),
    },
    { title: 'Code', dataIndex: 'memberCode', key: 'code', width: 110 },
    { title: 'Phone', dataIndex: 'phone', key: 'phone' },
    { title: 'Status', dataIndex: 'currentStatus', key: 'status', render: (s) => <StatusBadge status={s} /> },
    { title: 'Expires', dataIndex: 'membershipEndDate', key: 'expires', render: fmtDate },
    {
      title: 'Last check-in', dataIndex: 'lastCheckin', key: 'checkin',
      render: (d) => d ? fmtDateTime(d) : <Text type="secondary">Never</Text>,
    },
    {
      title: '', key: 'actions', width: 100,
      render: (_, m) => (
        <Space size={4}>
          <Button size="small" icon={<EditOutlined />} onClick={() => setProfileId(m._id)} />
          <Popconfirm title="Remove assignment?" onConfirm={() => unassign(m._id)} okText="Yes" cancelText="No" okButtonProps={{ danger: true }}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>
          My Members <span style={{ color: '#888', fontSize: 15 }}>({members.length})</span>
        </Title>
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => setAssigning(true)}>
          Assign member
        </Button>
      </div>

      <ErrorBox error={error} />

      <Card style={{ marginBottom: 12 }}>
        <Row gutter={[12, 8]}>
          <Col xs={24} sm={12} lg={8}>
            <Input prefix={<SearchOutlined />} value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Name, phone, member code…" allowClear />
          </Col>
          <Col xs={12} sm={6} lg={4}>
            <Select value={status} onChange={setStatus} style={{ width: '100%' }}>
              <Select.Option value="all">All statuses</Select.Option>
              <Select.Option value="active">Active</Select.Option>
              <Select.Option value="expiring_soon">Expiring soon</Select.Option>
              <Select.Option value="expired">Expired</Select.Option>
              <Select.Option value="frozen">Frozen</Select.Option>
            </Select>
          </Col>
        </Row>
      </Card>

      <Card>
        <Table dataSource={members} columns={columns} rowKey="_id" loading={loading}
          size="small" scroll={{ x: true }}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} members` }}
          locale={{ emptyText: 'No members assigned yet. Use "Assign member" to add one.' }}
        />
      </Card>

      {profileId && (
        <MemberProfileModal
          memberId={profileId}
          onClose={() => setProfileId(null)}
          onChanged={load}
        />
      )}

      {assigning && (
        <AssignModal onClose={() => setAssigning(false)} onDone={() => { setAssigning(false); load(); }} />
      )}
    </div>
  );
}

/* ── Member profile modal ── */
function MemberProfileModal({ memberId, onClose, onChanged }) {
  const [data, setData]     = useState(null);
  const [error, setError]   = useState('');
  const [noteModal, setNoteModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [healthModal, setHealthModal] = useState(false);

  const load = () =>
    api.get(`/trainer/members/${memberId}`)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, [memberId]);

  const deleteNote = async (noteId) => {
    try { await api.delete(`/trainer/members/${memberId}/notes/${noteId}`); load(); }
    catch (e) { setError(e.message); }
  };

  const m = data?.member;

  const tabItems = !data ? [] : [
    {
      key: 'overview', label: 'Overview',
      children: (
        <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
          <Descriptions.Item label="Phone">{m.phone}</Descriptions.Item>
          <Descriptions.Item label="ID">{m.idNumber}</Descriptions.Item>
          <Descriptions.Item label="Gender">{m.gender || '—'}</Descriptions.Item>
          <Descriptions.Item label="Joined">{fmtDate(m.joinDate)}</Descriptions.Item>
          <Descriptions.Item label="Status"><StatusBadge status={m.currentStatus} /></Descriptions.Item>
          <Descriptions.Item label="Membership ends">{m.membershipEndDate ? fmtDate(m.membershipEndDate) : '—'}</Descriptions.Item>
          <Descriptions.Item label="Emergency">{m.emergencyName || '—'} {m.emergencyPhone || ''}</Descriptions.Item>
          <Descriptions.Item label="Notes">{m.notes || '—'}</Descriptions.Item>
        </Descriptions>
      ),
    },
    {
      key: 'goals', label: 'Goals',
      children: (
        <>
          <Button size="small" icon={<PlusOutlined />} onClick={() => setGoalModal(true)} style={{ marginBottom: 10 }}>
            Add goal
          </Button>
          {data.goals.length === 0 ? (
            <Text type="secondary">No goals yet.</Text>
          ) : (
            data.goals.map((g) => (
              <div key={g._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <Space><Tag color="gold">{GOAL_LABEL[g.goalType]}</Tag><Tag color={g.status === 'active' ? 'green' : 'default'}>{g.status}</Tag></Space>
                {g.targetValue && <div style={{ marginTop: 4 }}>Target: {g.targetValue}</div>}
                {g.targetDate && <div>By: {fmtDate(g.targetDate)}</div>}
                {g.motivation && <div style={{ color: '#888' }}>{g.motivation}</div>}
              </div>
            ))
          )}
        </>
      ),
    },
    {
      key: 'health', label: 'Health info',
      children: (
        <>
          <Button size="small" icon={<EditOutlined />} onClick={() => setHealthModal(true)} style={{ marginBottom: 10 }}>
            {data.health ? 'Edit health info' : 'Add health info'}
          </Button>
          {data.health ? (
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label="Conditions">{data.health.conditions || '—'}</Descriptions.Item>
              <Descriptions.Item label="Injuries">{data.health.injuries || '—'}</Descriptions.Item>
              <Descriptions.Item label="Allergies">{data.health.allergies || '—'}</Descriptions.Item>
              <Descriptions.Item label="Medications">{data.health.medications || '—'}</Descriptions.Item>
              <Descriptions.Item label="Doctor clearance">{data.health.doctorClearance ? 'Yes' : 'No'}</Descriptions.Item>
              {data.health.redFlags && (
                <Descriptions.Item label="Red flags">
                  <Alert type="error" message={data.health.redFlags} showIcon />
                </Descriptions.Item>
              )}
            </Descriptions>
          ) : <Text type="secondary">No health info recorded.</Text>}
        </>
      ),
    },
    {
      key: 'notes', label: 'My notes',
      children: (
        <>
          <Button size="small" icon={<PlusOutlined />} onClick={() => setNoteModal(true)} style={{ marginBottom: 10 }}>
            Add note
          </Button>
          {data.notes.length === 0 ? (
            <Text type="secondary">No notes yet.</Text>
          ) : (
            data.notes.map((n) => (
              <div key={n._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <Space><Tag color={NOTE_TAG_COLOR[n.tag]}>{n.tag}</Tag><Text type="secondary" style={{ fontSize: 11 }}>{fmtDateTime(n.createdAt)}</Text></Space>
                  <div style={{ marginTop: 4 }}>{n.note}</div>
                </div>
                <Popconfirm title="Delete note?" onConfirm={() => deleteNote(n._id)} okButtonProps={{ danger: true }}>
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </div>
            ))
          )}
        </>
      ),
    },
    {
      key: 'sessions', label: 'Sessions',
      children: (
        <Table size="small" dataSource={data.sessions} rowKey="_id" pagination={false}
          columns={[
            { title: 'Date', dataIndex: 'startAt', render: fmtDateTime },
            { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{t}</Tag> },
            { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={s === 'completed' ? 'green' : s === 'cancelled' ? 'red' : 'blue'}>{s}</Tag> },
            { title: 'Notes', dataIndex: 'notes', render: (n) => n || '—' },
          ]}
        />
      ),
    },
    {
      key: 'plans', label: 'Plans',
      children: (
        <Table size="small" dataSource={data.memberPlans} rowKey="_id" pagination={false}
          columns={[
            { title: 'Plan', render: (_, p) => p.planId?.name || '—' },
            { title: 'Goal', render: (_, p) => p.planId?.goal || '—' },
            { title: 'Start', dataIndex: 'startDate', render: fmtDate },
            { title: 'End', dataIndex: 'endDate', render: (d) => d ? fmtDate(d) : '—' },
            { title: 'Status', dataIndex: 'status', render: (s) => <Tag color={s === 'active' ? 'green' : 'default'}>{s}</Tag> },
          ]}
        />
      ),
    },
    {
      key: 'attendance', label: 'Attendance',
      children: (
        <Table size="small" dataSource={data.attendance} rowKey="_id" pagination={{ pageSize: 10 }}
          columns={[
            { title: 'Date', dataIndex: 'scannedAt', render: fmtDateTime },
            { title: 'Result', dataIndex: 'result', render: (r) => <Tag color={r === 'allowed' || r === 'exception' ? 'green' : 'red'}>{r}</Tag> },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <Modal
        open onCancel={onClose} footer={null} width={820} destroyOnClose
        title={m ? `${m.fullName} — ${m.memberCode}` : 'Member profile'}
        styles={{ body: { maxHeight: '78vh', overflowY: 'auto', padding: '12px 24px' } }}
      >
        <ErrorBox error={error} />
        {!m && !error && <Text type="secondary">Loading…</Text>}
        {m && (
          <>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
              {m.photoUrl
                ? <Avatar size={64} src={`/api/files/${m.photoUrl.split('/').pop()}`} style={{ borderRadius: 10 }} />
                : <Avatar size={64} style={{ background: '#6c47ff', fontSize: 24, borderRadius: 10 }}>{m.fullName[0]}</Avatar>
              }
              <div>
                <Title level={4} style={{ margin: 0 }}>{m.fullName}</Title>
                <StatusBadge status={m.currentStatus} />
                {m.membershipEndDate && <Text type="secondary" style={{ marginLeft: 8 }}>ends {fmtDate(m.membershipEndDate)}</Text>}
              </div>
            </div>
            <Tabs items={tabItems} size="small" />
          </>
        )}
      </Modal>

      {noteModal && (
        <AddNoteModal memberId={memberId}
          onClose={() => setNoteModal(false)}
          onDone={() => { setNoteModal(false); load(); }}
        />
      )}
      {goalModal && (
        <AddGoalModal memberId={memberId}
          onClose={() => setGoalModal(false)}
          onDone={() => { setGoalModal(false); load(); }}
        />
      )}
      {healthModal && m && (
        <HealthModal memberId={memberId} existing={data?.health}
          onClose={() => setHealthModal(false)}
          onDone={() => { setHealthModal(false); load(); }}
        />
      )}
    </>
  );
}

function AddNoteModal({ memberId, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const submit = async (v) => {
    setLoading(true);
    try { await api.post(`/trainer/members/${memberId}/notes`, v); onDone(); }
    catch (e) { form.setFields([{ name: 'note', errors: [e.message] }]); }
    finally { setLoading(false); }
  };
  return (
    <Modal title="Add note" open onCancel={onClose} footer={null} destroyOnClose>
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Tag" name="tag" initialValue="general">
          <Select>
            {Object.entries(NOTE_TAG_COLOR).map(([k]) => (
              <Select.Option key={k} value={k}>{k}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item label="Note" name="note" rules={[{ required: true }]}>
          <TextArea rows={4} />
        </Form.Item>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Save</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}

function AddGoalModal({ memberId, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const submit = async (v) => {
    setLoading(true);
    try { await api.post(`/trainer/members/${memberId}/goals`, v); onDone(); }
    catch (e) { form.setFields([{ name: 'goalType', errors: [e.message] }]); }
    finally { setLoading(false); }
  };
  return (
    <Modal title="Add goal" open onCancel={onClose} footer={null} destroyOnClose>
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Goal type" name="goalType" rules={[{ required: true }]}>
          <Select>{Object.entries(GOAL_LABEL).map(([k, v]) => <Select.Option key={k} value={k}>{v}</Select.Option>)}</Select>
        </Form.Item>
        <Row gutter={12}>
          <Col span={12}><Form.Item label="Target value" name="targetValue"><Input placeholder="e.g. 75 kg" /></Form.Item></Col>
          <Col span={12}><Form.Item label="Target date" name="targetDate"><Input type="date" /></Form.Item></Col>
        </Row>
        <Form.Item label="Motivation" name="motivation"><TextArea rows={2} /></Form.Item>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Save</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}

function HealthModal({ memberId, existing, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  useEffect(() => { if (existing) form.setFieldsValue(existing); }, [existing]);
  const submit = async (v) => {
    setLoading(true);
    try { await api.put(`/trainer/members/${memberId}/health`, v); onDone(); }
    catch (e) { form.setFields([{ name: 'conditions', errors: [e.message] }]); }
    finally { setLoading(false); }
  };
  return (
    <Modal title="Health info" open onCancel={onClose} footer={null} destroyOnClose width={560}>
      <Alert type="warning" message="Health data is sensitive and audit-logged." showIcon style={{ marginBottom: 12 }} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Medical conditions" name="conditions"><TextArea rows={2} /></Form.Item>
        <Form.Item label="Injuries" name="injuries"><TextArea rows={2} /></Form.Item>
        <Form.Item label="Allergies" name="allergies"><Input /></Form.Item>
        <Form.Item label="Medications" name="medications"><Input /></Form.Item>
        <Form.Item label="Red flags (shown highlighted)" name="redFlags"><Input /></Form.Item>
        <Form.Item label="Doctor clearance obtained" name="doctorClearance" initialValue={false}>
          <Select><Select.Option value={true}>Yes</Select.Option><Select.Option value={false}>No</Select.Option></Select>
        </Form.Item>
        <Space><Button type="primary" htmlType="submit" loading={loading}>Save</Button><Button onClick={onClose}>Cancel</Button></Space>
      </Form>
    </Modal>
  );
}

function AssignModal({ onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [allMembers, setAll]  = useState([]);

  useEffect(() => {
    api.get('/members', { params: { status: 'active' } })
      .then((r) => setAll(r.data.members || [])).catch(() => {});
  }, []);

  const submit = async (v) => {
    setLoading(true); setError('');
    try { await api.post('/trainer/members/assign', { memberId: v.memberId }); onDone(); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <Modal title="Assign member to me" open onCancel={onClose} footer={null} destroyOnClose>
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Member" name="memberId" rules={[{ required: true }]}>
          <Select showSearch placeholder="Search member…"
            filterOption={(v, o) => o.label.toLowerCase().includes(v.toLowerCase())}
            options={allMembers.map((m) => ({ value: m._id, label: `${m.fullName} (${m.memberCode})` }))}
          />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>Assign</Button>
          <Button onClick={onClose}>Cancel</Button>
        </Space>
      </Form>
    </Modal>
  );
}
