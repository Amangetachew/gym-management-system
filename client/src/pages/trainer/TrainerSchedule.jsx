import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, Button, Modal, Form, Input, Select, Space, Tag, Typography,
  Row, Col, Badge, Tooltip, Popconfirm, Alert, TimePicker, DatePicker,
} from 'antd';
import {
  PlusOutlined, LeftOutlined, RightOutlined, CheckOutlined,
  CloseOutlined, EditOutlined, DeleteOutlined,
} from '@ant-design/icons';
import api, { fmtDate } from '../../api.js';
import { ErrorBox } from '../../components/ui.jsx';

const { Title, Text } = Typography;

const TYPE_COLOR  = { personal: '#d4ad4a', group: '#2e7d32', assessment: '#14130f', blocked: '#aaa' };
const TYPE_LABEL  = { personal: 'Personal', group: 'Group', assessment: 'Assessment', blocked: 'Blocked' };
const STATUS_COLOR= { scheduled: 'blue', confirmed: 'cyan', completed: 'green', cancelled: 'default', no_show: 'orange' };

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 – 21:00

function isoDate(d) { return d.toISOString().slice(0, 10); }

function addDays(date, n) {
  const d = new Date(date); d.setDate(d.getDate() + n); return d;
}

function weekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export default function TrainerSchedule() {
  const [view, setView]         = useState('week'); // 'week' | 'day'
  const [anchor, setAnchor]     = useState(new Date());
  const [sessions, setSessions] = useState([]);
  const [members, setMembers]   = useState([]);
  const [error, setError]       = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing]   = useState(null);
  const [prefill, setPrefill]   = useState(null); // { date, hour } for clicking a slot

  /* ── date range for current view ── */
  const rangeStart = view === 'week' ? weekStart(anchor) : (() => { const d = new Date(anchor); d.setHours(0,0,0,0); return d; })();
  const rangeEnd   = view === 'week' ? addDays(rangeStart, 7) : addDays(rangeStart, 1);
  const days       = view === 'week'
    ? Array.from({ length: 7 }, (_, i) => addDays(rangeStart, i))
    : [rangeStart];

  const load = useCallback(() => {
    api.get('/trainer/sessions', {
      params: { from: isoDate(rangeStart), to: isoDate(addDays(rangeEnd, -1)) },
    }).then((r) => setSessions(r.data.sessions || [])).catch((e) => setError(e.message));
  }, [isoDate(rangeStart)]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api.get('/trainer/members').then((r) => setMembers(r.data.members || [])).catch(() => {});
  }, []);

  /* ── session helpers ── */
  const sessionsOnDay = (day) => {
    const ds = isoDate(day);
    return sessions.filter((s) => isoDate(new Date(s.startAt)) === ds);
  };

  const complete = async (id) => {
    try { await api.post(`/trainer/sessions/${id}/complete`); load(); }
    catch (e) { setError(e.message); }
  };

  const cancel = async (id) => {
    try { await api.post(`/trainer/sessions/${id}/cancel`, { reason: 'Cancelled by trainer' }); load(); }
    catch (e) { setError(e.message); }
  };

  const remove = async (id) => {
    try { await api.delete(`/trainer/sessions/${id}`); load(); }
    catch (e) { setError(e.message); }
  };

  /* ── navigation ── */
  const prev = () => setAnchor(a => addDays(a, view === 'week' ? -7 : -1));
  const next = () => setAnchor(a => addDays(a, view === 'week' ? 7 : 1));
  const goToday = () => setAnchor(new Date());

  const viewLabel = view === 'week'
    ? `${fmtDate(rangeStart)} – ${fmtDate(addDays(rangeEnd, -1))}`
    : fmtDate(rangeStart);

  /* ── slot click → open create modal with prefill ── */
  const slotClick = (day, hour) => {
    setPrefill({ date: isoDate(day), hour });
    setCreating(true);
  };

  return (
    <div>
      {/* ── toolbar ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>My Schedule</Title>
        <Space>
          <Button size="small" onClick={goToday}>Today</Button>
          <Button size="small" icon={<LeftOutlined />} onClick={prev} />
          <Text strong style={{ minWidth: 200, textAlign: 'center', display: 'inline-block' }}>{viewLabel}</Text>
          <Button size="small" icon={<RightOutlined />} onClick={next} />
        </Space>
        <Select value={view} onChange={setView} size="small" style={{ width: 90 }}>
          <Select.Option value="week">Week</Select.Option>
          <Select.Option value="day">Day</Select.Option>
        </Select>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setPrefill(null); setCreating(true); }}>
          Add session
        </Button>
      </div>

      <ErrorBox error={error} />

      {/* ── calendar grid ── */}
      <Card styles={{ body: { padding: 0, overflowX: 'auto' } }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: view === 'week' ? 700 : 300 }}>
          <thead>
            <tr>
              <th style={{ width: 52, background: '#f8f7ff', borderBottom: '2px solid #ede9ff', padding: '8px 4px', fontSize: 11, color: '#9099b2' }}>
                TIME
              </th>
              {days.map((d) => {
                const isToday = isoDate(d) === isoDate(new Date());
                return (
                  <th key={isoDate(d)} style={{
                    background: isToday ? '#f0eeff' : '#f8f7ff',
                    borderBottom: '2px solid #ede9ff',
                    borderLeft: '1px solid #ede9ff',
                    padding: '8px 6px',
                    textAlign: 'center',
                    minWidth: view === 'week' ? 110 : undefined,
                  }}>
                    <div style={{ fontSize: 11, color: '#9099b2', textTransform: 'uppercase' }}>
                      {d.toLocaleDateString('en-GB', { weekday: 'short' })}
                    </div>
                    <div style={{
                      fontSize: 18, fontWeight: 800, color: isToday ? '#6c47ff' : '#1a1035',
                      lineHeight: 1.2,
                    }}>
                      {d.getDate()}
                    </div>
                    {sessionsOnDay(d).length > 0 && (
                      <Badge count={sessionsOnDay(d).length} color="#6c47ff" size="small" />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {HOURS.map((h) => (
              <tr key={h} style={{ height: 56 }}>
                <td style={{
                  textAlign: 'right', paddingRight: 8, fontSize: 11, color: '#9099b2',
                  borderTop: '1px solid #f0eeff', verticalAlign: 'top', paddingTop: 4,
                  background: '#fafafe',
                }}>
                  {String(h).padStart(2, '0')}:00
                </td>
                {days.map((d) => {
                  const slotSessions = sessionsOnDay(d).filter((s) => {
                    const sh = new Date(s.startAt).getHours();
                    return sh === h;
                  });
                  return (
                    <td key={isoDate(d)} style={{
                      borderTop: '1px solid #f0eeff', borderLeft: '1px solid #f0eeff',
                      verticalAlign: 'top', padding: 2, cursor: 'pointer',
                      background: isoDate(d) === isoDate(new Date()) ? '#fdfcff' : '#fff',
                    }}
                      onClick={() => slotClick(d, h)}
                    >
                      {slotSessions.map((s) => (
                        <SessionChip
                          key={s._id} session={s}
                          onEdit={() => { setEditing(s); }}
                          onComplete={() => complete(s._id)}
                          onCancel={() => cancel(s._id)}
                          onDelete={() => remove(s._id)}
                        />
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* ── Modals ── */}
      {creating && (
        <SessionModal
          members={members}
          prefill={prefill}
          onClose={() => setCreating(false)}
          onDone={() => { setCreating(false); load(); }}
        />
      )}
      {editing && (
        <SessionModal
          session={editing}
          members={members}
          onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

/* ── SessionChip: a coloured pill in the calendar cell ── */
function SessionChip({ session: s, onEdit, onComplete, onCancel, onDelete }) {
  const start = new Date(s.startAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const name  = s.memberId?.fullName || s.title || TYPE_LABEL[s.type];
  const done  = s.status === 'completed' || s.status === 'cancelled';

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        background: TYPE_COLOR[s.type] || '#6c47ff',
        borderRadius: 6,
        padding: '3px 6px',
        marginBottom: 2,
        opacity: done ? 0.5 : 1,
        cursor: 'default',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Text style={{ color: '#fff', fontSize: 11, fontWeight: 600, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {start} {name}
        </Text>
        {!done && (
          <Space size={2}>
            <Tooltip title="Mark done"><CheckOutlined style={{ color: '#fff', fontSize: 10, cursor: 'pointer' }} onClick={onComplete} /></Tooltip>
            <Tooltip title="Edit"><EditOutlined style={{ color: '#fff', fontSize: 10, cursor: 'pointer' }} onClick={onEdit} /></Tooltip>
            <Tooltip title="Cancel"><CloseOutlined style={{ color: '#fff', fontSize: 10, cursor: 'pointer' }} onClick={onCancel} /></Tooltip>
          </Space>
        )}
        {done && <Tag color={STATUS_COLOR[s.status]} style={{ fontSize: 9, margin: 0, padding: '0 4px' }}>{s.status}</Tag>}
      </div>
    </div>
  );
}

/* ── Create / Edit Session Modal ── */
function SessionModal({ session, members, prefill, onClose, onDone }) {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const editing = !!session;

  useEffect(() => {
    if (editing) {
      const s = session;
      form.setFieldsValue({
        memberId: s.memberId?._id || s.memberId || undefined,
        type: s.type,
        title: s.title,
        date: s.startAt ? s.startAt.slice(0, 10) : '',
        startTime: s.startAt ? new Date(s.startAt).toTimeString().slice(0, 5) : '',
        durationMin: Math.round((new Date(s.endAt) - new Date(s.startAt)) / 60000),
        location: s.location,
        notes: s.notes,
      });
    } else {
      form.setFieldsValue({
        type: 'personal',
        date: prefill?.date || new Date().toISOString().slice(0, 10),
        startTime: prefill?.hour ? `${String(prefill.hour).padStart(2, '0')}:00` : '09:00',
        durationMin: 60,
      });
    }
  }, [session, prefill]);

  const submit = async (values) => {
    setLoading(true); setError('');
    try {
      const startAt = new Date(`${values.date}T${values.startTime}:00`);
      const endAt   = new Date(startAt.getTime() + (values.durationMin || 60) * 60000);

      const payload = {
        memberId: values.memberId || null,
        type: values.type,
        title: values.title || '',
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        location: values.location || '',
        notes: values.notes || '',
        recurrence: values.recurrenceType !== 'none' && !editing
          ? { type: values.recurrenceType, days: values.recurrenceDays || [], times: values.recurrenceTimes || 8 }
          : null,
      };

      if (editing) {
        await api.put(`/trainer/sessions/${session._id}`, { ...payload, scope: values.scope || 'one' });
      } else {
        await api.post('/trainer/sessions', payload);
      }
      onDone();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const type = Form.useWatch('type', form);
  const recType = Form.useWatch('recurrenceType', form) || 'none';

  return (
    <Modal
      title={editing ? 'Edit session' : 'New session'}
      open onCancel={onClose} footer={null} destroyOnHidden width={520}
    >
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Type" name="type" rules={[{ required: true }]}>
              <Select>
                <Select.Option value="personal">Personal training</Select.Option>
                <Select.Option value="group">Group class</Select.Option>
                <Select.Option value="assessment">Assessment</Select.Option>
                <Select.Option value="blocked">Block time</Select.Option>
              </Select>
            </Form.Item>
          </Col>
          <Col span={12}>
            {type !== 'blocked' ? (
              <Form.Item label="Member" name="memberId">
                <Select showSearch allowClear placeholder="Search member…"
                  filterOption={(v, o) => o.label.toLowerCase().includes(v.toLowerCase())}
                  options={members.map((m) => ({ value: m._id, label: m.fullName }))}
                />
              </Form.Item>
            ) : (
              <Form.Item label="Label" name="title">
                <Input placeholder="e.g. Lunch break" />
              </Form.Item>
            )}
          </Col>
        </Row>

        {type === 'group' && (
          <Form.Item label="Class name" name="title">
            <Input placeholder="e.g. HIIT class" />
          </Form.Item>
        )}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Date" name="date" rules={[{ required: true }]}>
              <Input type="date" />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="Start time" name="startTime" rules={[{ required: true }]}>
              <Input type="time" />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="Duration (min)" name="durationMin">
              <Select>
                {[30, 45, 60, 75, 90, 120].map((v) => (
                  <Select.Option key={v} value={v}>{v} min</Select.Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item label="Location / room" name="location">
              <Input placeholder="Gym floor, Room 2…" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Notes" name="notes">
              <Input placeholder="Optional notes" />
            </Form.Item>
          </Col>
        </Row>

        {!editing && (
          <>
            <Form.Item label="Repeat" name="recurrenceType" initialValue="none">
              <Select>
                <Select.Option value="none">No repeat</Select.Option>
                <Select.Option value="daily">Daily</Select.Option>
                <Select.Option value="weekly">Weekly on selected days</Select.Option>
              </Select>
            </Form.Item>
            {recType === 'weekly' && (
              <Form.Item label="Repeat on" name="recurrenceDays">
                <Select mode="multiple" placeholder="Select days">
                  {['MON','TUE','WED','THU','FRI','SAT','SUN'].map((d) => (
                    <Select.Option key={d} value={d}>{d}</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            )}
            {recType !== 'none' && (
              <Form.Item label="Number of occurrences" name="recurrenceTimes" initialValue={8}>
                <Input type="number" min={2} max={52} />
              </Form.Item>
            )}
          </>
        )}

        {editing && session?.recurrenceId && (
          <Form.Item label="Apply changes to" name="scope" initialValue="one">
            <Select>
              <Select.Option value="one">This session only</Select.Option>
              <Select.Option value="following">This and following</Select.Option>
              <Select.Option value="all">All in series</Select.Option>
            </Select>
          </Form.Item>
        )}

        <Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" loading={loading}>Save</Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>
      </Form>
    </Modal>
  );
}
