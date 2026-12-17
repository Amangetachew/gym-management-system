import React, { useEffect, useState } from 'react';
import { Table, Input, Select, Button, Space, Card, Row, Col, Avatar, Tag, Typography, Popconfirm, Tooltip } from 'antd';
import { SearchOutlined, DownloadOutlined, PlusOutlined, EyeOutlined, StopOutlined, CheckCircleOutlined } from '@ant-design/icons';
import api, { fmtDate, downloadCsv } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge, ErrorBox } from '../components/ui.jsx';
import MemberFormModal from '../components/MemberFormModal.jsx';
import MemberProfileModal from '../components/MemberProfileModal.jsx';

const { Title } = Typography;

export default function Members() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('joinDate');
  const [order, setOrder] = useState('desc');
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // modal state
  const [registerOpen, setRegisterOpen] = useState(false);
  const [profileId, setProfileId] = useState(null); // non-null = profile modal open

  // ── data loading ─────────────────────────────────────────────────────────
  const fetchMembers = (params = {}) => {
    setLoading(true);
    api.get('/members', {
      params: {
        q: params.q ?? q,
        status: params.status ?? status,
        sort: params.sort ?? sort,
        order: params.order ?? order,
        branchId: (params.branchId ?? branchId) || undefined,
      },
    })
      .then((r) => { setData(r.data); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  // mount: branches + members in parallel
  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/branches').catch(() => ({ data: { branches: [] } })),
      api.get('/members', { params: { q, status, sort, order } }),
    ]).then(([bRes, mRes]) => {
      setBranches(bRes.data.branches || []);
      setData(mRes.data);
      setError('');
    }).catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // filter changes
  useEffect(() => {
    const t = setTimeout(() => fetchMembers(), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, status, sort, order, branchId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── deactivate / reactivate inline ───────────────────────────────────────
  const toggleActive = async (m) => {
    try {
      await api.post(`/members/${m._id}/${m.active ? 'deactivate' : 'activate'}`);
      fetchMembers();
    } catch (e) { setError(e.message); }
  };

  // ── columns ──────────────────────────────────────────────────────────────
  const columns = [
    {
      title: '', dataIndex: 'photoUrl', key: 'photo', width: 48,
      render: (url, m) => url
        ? <Avatar src={`/api/files/${url.split('/').pop()}`} />
        : <Avatar style={{ background: '#0f6b5c' }}>{(m.fullName || '?')[0].toUpperCase()}</Avatar>,
    },
    { title: 'Code', dataIndex: 'memberCode', key: 'code', width: 110 },
    {
      title: 'Name', dataIndex: 'fullName', key: 'name',
      render: (name, m) => (
        <Space size={4}>
          <span
            className="link"
            style={{ cursor: 'pointer' }}
            onClick={() => setProfileId(m._id)}
          >
            {name}
          </span>
          {!m.active && <Tag color="error">deactivated</Tag>}
        </Space>
      ),
    },
    { title: 'Phone', dataIndex: 'phone', key: 'phone' },
    {
      title: 'Status', dataIndex: 'currentStatus', key: 'status',
      render: (s) => <StatusBadge status={s} />,
    },
    { title: 'Expires', dataIndex: 'membershipEndDate', key: 'expires', render: fmtDate },
    { title: 'Joined', dataIndex: 'joinDate', key: 'joined', render: fmtDate },
    {
      title: 'Actions', key: 'actions', width: 130, fixed: 'right',
      render: (_, m) => (
        <Space size={4}>
          <Tooltip title="View profile">
            <Button
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setProfileId(m._id)}
            />
          </Tooltip>
          <Tooltip title={m.active ? 'Deactivate' : 'Reactivate'}>
            <Popconfirm
              title={m.active ? 'Deactivate this member?' : 'Reactivate this member?'}
              onConfirm={() => toggleActive(m)}
              okText="Yes"
              cancelText="No"
              okButtonProps={m.active ? { danger: true } : {}}
            >
              <Button
                size="small"
                danger={m.active}
                icon={m.active ? <StopOutlined /> : <CheckCircleOutlined />}
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>
          Members {data ? <span style={{ color: '#888', fontSize: 16 }}>({data.count})</span> : ''}
        </Title>
        <Button
          icon={<DownloadOutlined />}
          onClick={() => downloadCsv('/members', { q, status, sort, order, branchId })}
        >
          Export CSV
        </Button>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setRegisterOpen(true)}>
          Register member
        </Button>
      </div>

      <ErrorBox error={error} />

      <Card style={{ marginBottom: 16 }}>
        <Row gutter={[12, 8]}>
          <Col xs={24} sm={12} lg={6}>
            <Input
              prefix={<SearchOutlined />}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, phone, ID, code…"
              allowClear
            />
          </Col>
          <Col xs={12} sm={6} lg={4}>
            <Select value={status} onChange={setStatus} style={{ width: '100%' }}>
              <Select.Option value="all">All statuses</Select.Option>
              <Select.Option value="active">Active</Select.Option>
              <Select.Option value="expiring_soon">Expiring soon</Select.Option>
              <Select.Option value="expired">Expired</Select.Option>
              <Select.Option value="frozen">Frozen</Select.Option>
              <Select.Option value="none">No membership</Select.Option>
            </Select>
          </Col>
          <Col xs={12} sm={6} lg={4}>
            <Select value={sort} onChange={setSort} style={{ width: '100%' }}>
              <Select.Option value="joinDate">Join date</Select.Option>
              <Select.Option value="fullName">Name</Select.Option>
              <Select.Option value="membershipEndDate">Expiry date</Select.Option>
              <Select.Option value="memberCode">Member code</Select.Option>
            </Select>
          </Col>
          <Col xs={12} sm={6} lg={3}>
            <Select value={order} onChange={setOrder} style={{ width: '100%' }}>
              <Select.Option value="desc">Descending</Select.Option>
              <Select.Option value="asc">Ascending</Select.Option>
            </Select>
          </Col>
          {user.role === 'owner' && (
            <Col xs={12} sm={6} lg={4}>
              <Select value={branchId} onChange={setBranchId} style={{ width: '100%' }}>
                <Select.Option value="">All branches</Select.Option>
                {branches.map((b) => (
                  <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>
                ))}
              </Select>
            </Col>
          )}
        </Row>
      </Card>

      <Card>
        <Table
          dataSource={data?.members || []}
          columns={columns}
          rowKey="_id"
          loading={loading}
          pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (t) => `${t} members` }}
          scroll={{ x: true }}
          size="small"
        />
      </Card>

      {/* Register — in-place modal */}
      <MemberFormModal
        open={registerOpen}
        memberId={null}
        onClose={() => setRegisterOpen(false)}
        onDone={(newId) => {
          setRegisterOpen(false);
          fetchMembers();
          setProfileId(newId); // open profile immediately after register
        }}
      />

      {/* Profile — in-place modal */}
      <MemberProfileModal
        open={!!profileId}
        memberId={profileId}
        onClose={() => setProfileId(null)}
        onChanged={fetchMembers}
      />
    </div>
  );
}
