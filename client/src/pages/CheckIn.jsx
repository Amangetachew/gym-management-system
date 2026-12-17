import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Input, Card, Table, Tag, Button, Space, DatePicker, Typography, Alert, Statistic, Row, Col, Avatar } from 'antd';
import { ScanOutlined } from '@ant-design/icons';
import api, { fmtDate } from '../api.js';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function CheckIn() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [list, setList] = useState(null);
  const [listDate, setListDate] = useState('');
  const inputRef = useRef(null);

  const focus = () => setTimeout(() => inputRef.current?.focus(), 30);
  useEffect(() => { focus(); }, []);

  const loadList = async (date) => {
    try {
      const r = await api.get('/checkin/list', { params: date ? { date } : {} });
      setList(r.data);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { loadList(listDate); }, [listDate]);

  const scan = async (e) => {
    e.preventDefault();
    setError('');
    const c = code.trim();
    if (!c) return;
    try {
      const r = await api.post('/checkin', { code: c });
      setResult(r.data);
      loadList(listDate);
    } catch (err) {
      setError(err.message);
    }
    setCode('');
    focus();
  };

  const allowException = async () => {
    try {
      const r = await api.post('/checkin', { code: result.member?.memberCode || code, allowException: true });
      setResult(r.data);
      loadList(listDate);
    } catch (err) { setError(err.message); }
    setCode('');
    focus();
  };

  const attendanceColumns = [
    { title: 'Time', dataIndex: 'scannedAt', key: 'time', render: (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) },
    {
      title: 'Member', dataIndex: 'memberId', key: 'member',
      render: (m) => m ? <a className="link" href={`/members/${m._id}`}>{m.fullName}</a> : <Text type="secondary">unknown</Text>,
    },
    { title: 'Code', dataIndex: 'memberCode', key: 'code' },
    {
      title: 'Result', dataIndex: 'result', key: 'result',
      render: (r) => {
        const color = r === 'allowed' || r === 'exception' ? 'success' : r === 'duplicate' ? 'warning' : 'error';
        return <Tag color={color}>{r}</Tag>;
      },
    },
    { title: 'Reason', dataIndex: 'reason', key: 'reason', render: (r) => r || '—' },
  ];

  return (
    <div className="checkin-wrap">
      <Title level={3}>Check-in</Title>
      <Text type="secondary">Scan the member card with a USB scanner, or type the code (e.g. G1-000123).</Text>

      <Card style={{ marginTop: 16, marginBottom: 16, textAlign: 'center' }}>
        <form onSubmit={scan}>
          <Input
            ref={inputRef}
            className="scan-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Scan or type member code…"
            prefix={<ScanOutlined />}
            size="large"
            autoComplete="off"
            autoFocus
            style={{ maxWidth: 400, fontSize: '1.3rem', textAlign: 'center' }}
          />
        </form>
      </Card>

      <ErrorBox error={error} />

      {result && (
        <ResultCard result={result} user={user}
          onRenew={() => navigate(`/members/${result.member?._id}`)}
          onException={allowException}
          onClear={() => { setResult(null); focus(); }}
        />
      )}

      <Card
        style={{ marginTop: 20 }}
        title={
          <Space>
            <span>Today's attendance</span>
            <DatePicker
              size="small"
              onChange={(_, dateStr) => setListDate(dateStr)}
              style={{ width: 140 }}
            />
          </Space>
        }
      >
        {list && (
          <>
            <Row gutter={16} style={{ marginBottom: 12 }}>
              <Col><Statistic title="Allowed" value={(list.counts.allowed || 0) + (list.counts.exception || 0)} valueStyle={{ color: '#1e7d3c' }} /></Col>
              <Col><Statistic title="Refused" value={list.counts.refused || 0} valueStyle={{ color: '#b3261e' }} /></Col>
              <Col><Statistic title="Duplicates" value={list.counts.duplicate || 0} valueStyle={{ color: '#c8922a' }} /></Col>
            </Row>
            <Table
              dataSource={list.rows}
              columns={attendanceColumns}
              rowKey="_id"
              pagination={false}
              size="small"
              scroll={{ x: true }}
              locale={{ emptyText: 'No scans yet for this day.' }}
            />
          </>
        )}
      </Card>
    </div>
  );
}

function ResultCard({ result, user, onRenew, onException, onClear }) {
  const d = result;
  const m = d.member;
  const verdict = { green: 'ALLOW ENTRY', orange: 'ALLOW — ENDS SOON', red: 'REFUSED' }[d.color] || d.result.toUpperCase();

  return (
    <div className={`result-card ${d.color}`} style={{ marginBottom: 16 }}>
      <div className="verdict">{verdict}</div>
      {d.reason && <p style={{ fontWeight: 600, margin: '8px 0' }}>{d.reason}</p>}
      {m && (
        <div style={{ marginTop: 8 }}>
          <Avatar
            size={80}
            src={m.photoUrl ? `/api/files/${m.photoUrl.split('/').pop()}` : undefined}
            style={{ background: '#0f6b5c', fontSize: 32 }}
          >
            {!m.photoUrl && m.fullName?.[0]?.toUpperCase()}
          </Avatar>
          <Title level={4} style={{ margin: '8px 0 2px' }}>{m.fullName}</Title>
          <Text>{m.memberCode}</Text>
          {d.subscription && (
            <div style={{ marginTop: 4 }}>
              <Text type="secondary">Plan: <strong>{d.subscription.planName}</strong> · Ends {fmtDate(d.subscription.endDate)}</Text>
            </div>
          )}
        </div>
      )}
      <Space style={{ marginTop: 16, justifyContent: 'center', display: 'flex', flexWrap: 'wrap' }}>
        {d.color !== 'green' && m && d.reason?.includes('expired') && (
          <Button type="primary" onClick={onRenew}>↻ Renew now</Button>
        )}
        {d.result === 'refused' && user.role === 'owner' && m && (
          <Button danger onClick={onException}>Allow as exception</Button>
        )}
        <Button onClick={onClear}>Next scan</Button>
      </Space>
    </div>
  );
}
