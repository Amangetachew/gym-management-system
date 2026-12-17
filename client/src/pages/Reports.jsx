import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tabs, Table, Card, Row, Col, Statistic, Select, Button, Input, Tag, Space, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import api, { fmt, fmtDate, downloadCsv, todayStr } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge, ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function Reports({ tab: initialTab }) {
  const { user } = useAuth();
  // Trainers can only see members + expiring tabs (income and plan-sales are owner/receptionist only)
  const defaultTab = user.role === 'trainer' ? 'members' : (initialTab || 'income');
  const [tab, setTab] = useState(defaultTab);
  const [from, setFrom] = useState(todayStr().slice(0, 8) + '01');
  const [to, setTo] = useState(todayStr());
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState([]);
  const [method, setMethod] = useState('');
  const [error, setError] = useState('');
  const [income, setIncome] = useState(null);
  const [members, setMembers] = useState(null);
  const [planSales, setPlanSales] = useState(null);
  const [expiring, setExpiring] = useState(null);
  const [loading, setLoading] = useState(false);

  // Load branches once on mount — independent of tab/filter changes
  useEffect(() => {
    api.get('/branches').then((r) => setBranches(r.data.branches || [])).catch(() => {});
  }, []);

  // Fetch report data whenever tab, filters, or branch changes
  useEffect(() => {
    setLoading(true); setError('');
    const params = { from, to, branchId: branchId || undefined, method: method || undefined };
    const fetchers = {
      income: () => api.get('/reports/income', { params }).then((r) => setIncome(r.data)),
      members: () => api.get('/reports/members', { params }).then((r) => setMembers(r.data)),
      plans: () => api.get('/reports/plan-sales', { params }).then((r) => setPlanSales(r.data)),
      expiring: () => api.get('/reports/expiring', { params: { branchId: branchId || undefined, status: 'expiring_soon' } }).then((r) => setExpiring(r.data)),
      expired: () => api.get('/reports/expiring', { params: { branchId: branchId || undefined, status: 'expired' } }).then((r) => setExpiring(r.data)),
    };
    fetchers[tab]?.().catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [tab, from, to, branchId, method]);

  const incomeColumns = [
    { title: 'Receipt', dataIndex: 'receiptNo', key: 'receipt', render: (n) => n || '—' },
    { title: 'Date', dataIndex: 'paidAt', key: 'date', render: fmtDate },
    { title: 'Member', dataIndex: ['memberId', 'fullName'], key: 'member' },
    { title: 'Plan', key: 'plan', render: (_, p) => p.subscriptionId?.planName || p.category },
    { title: 'Amount', dataIndex: 'amount', key: 'amount', render: (a) => `${fmt(a)} ETB` },
    { title: 'Method', dataIndex: 'method', key: 'method', render: (m) => <Tag>{m}</Tag> },
    { title: 'Staff', dataIndex: 'receivedByName', key: 'staff' },
    { title: 'Voided', dataIndex: 'voided', key: 'voided', render: (v) => v ? <Tag color="error">voided</Tag> : '' },
  ];

  const planColumns = [
    { title: 'Plan', dataIndex: 'plan', key: 'plan', render: (p) => <strong>{p}</strong> },
    { title: 'Sold', dataIndex: 'sold', key: 'sold' },
    { title: 'Revenue', dataIndex: 'revenue', key: 'revenue', render: (r) => `${fmt(r)} ETB` },
    { title: 'Discounts', dataIndex: 'discounts', key: 'discounts', render: (d) => `${fmt(d)} ETB` },
  ];

  const expiringColumns = [
    { title: 'Member', dataIndex: 'fullName', key: 'name', render: (n, m) => <Link className="link" to={`/members/${m._id}`}>{n}</Link> },
    { title: 'Phone', dataIndex: 'phone', key: 'phone' },
    { title: 'Plan', key: 'plan', render: (_, m) => m.currentSubscriptionId?.planName || '—' },
    { title: 'Ends', dataIndex: 'membershipEndDate', key: 'ends', render: fmtDate },
    { title: 'Branch', key: 'branch', render: (_, m) => m.branchId?.name },
    { title: 'Status', dataIndex: 'currentStatus', key: 'status', render: (s) => <StatusBadge status={s} /> },
  ];

  const DateFilters = () => (
    <Row gutter={[12, 8]} style={{ marginBottom: 16 }}>
      <Col xs={12} sm={5}><label style={{ fontSize: 12, color: '#888', display: 'block' }}>From</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Col>
      <Col xs={12} sm={5}><label style={{ fontSize: 12, color: '#888', display: 'block' }}>To</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Col>
      {tab === 'income' && (
        <Col xs={12} sm={4}>
          <label style={{ fontSize: 12, color: '#888', display: 'block' }}>Method</label>
          <Select value={method} onChange={setMethod} style={{ width: '100%' }}>
            <Select.Option value="">All</Select.Option>
            <Select.Option value="cash">Cash</Select.Option>
            <Select.Option value="transfer">Transfer</Select.Option>
          </Select>
        </Col>
      )}
      <Col xs={12} sm={4} style={{ display: 'flex', alignItems: 'flex-end' }}>
        <Button icon={<DownloadOutlined />} onClick={() => downloadCsv(
          tab === 'income' ? '/reports/income' : tab === 'members' ? '/reports/members' : '/reports/plan-sales',
          { from, to, branchId, method }
        )}>Export CSV</Button>
      </Col>
    </Row>
  );

  // Filter tabs by role — trainers cannot access income or plan-sales routes
  const allTabItems = [
    {
      key: 'income', label: 'Income', roles: ['owner', 'receptionist'],
      children: (
        <>
          <DateFilters />
          {income && (
            <>
              <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={12} sm={4}><Statistic title="Net received" value={fmt(income.totals.net)} suffix="ETB" valueStyle={{ color: '#6c47ff' }} /></Col>
                <Col xs={12} sm={4}><Statistic title="Cash" value={fmt(income.totals.cash)} suffix="ETB" /></Col>
                <Col xs={12} sm={4}><Statistic title="Transfer" value={fmt(income.totals.transfer)} suffix="ETB" /></Col>
                <Col xs={12} sm={4}><Statistic title="Discounts" value={fmt(income.totals.discounts)} suffix="ETB" /></Col>
                <Col xs={12} sm={4}><Statistic title="Voided" value={fmt(income.totals.voided)} suffix="ETB" valueStyle={{ color: '#e53935' }} /></Col>
              </Row>
              <Table dataSource={income.rows} columns={incomeColumns} rowKey="_id" size="small" scroll={{ x: true }} pagination={{ pageSize: 20 }} loading={loading} />
            </>
          )}
        </>
      ),
    },
    {
      key: 'members', label: 'Members', roles: ['owner', 'receptionist', 'trainer'],
      children: (
        <>
          <DateFilters />
          {members && (
            <Row gutter={[16, 16]}>
              <Col xs={12} sm={4}><Statistic title="New members" value={members.counts.newMembers} /></Col>
              <Col xs={12} sm={4}><Statistic title="Active now" value={members.counts.active} valueStyle={{ color: '#6c47ff' }} /></Col>
              <Col xs={12} sm={4}><Statistic title="Expiring soon" value={members.counts.expiringSoon} valueStyle={{ color: '#e67e22' }} /></Col>
              <Col xs={12} sm={4}><Statistic title="Frozen" value={members.counts.frozen} /></Col>
              <Col xs={12} sm={4}><Statistic title="Expired" value={members.counts.expired} valueStyle={{ color: '#e53935' }} /></Col>
            </Row>
          )}
        </>
      ),
    },
    {
      key: 'plans', label: 'Plan sales', roles: ['owner', 'receptionist'],
      children: (
        <>
          <DateFilters />
          {planSales && <Table dataSource={planSales.rows} columns={planColumns} rowKey="plan" size="small" pagination={false} loading={loading} />}
        </>
      ),
    },
    {
      key: 'expiring', label: 'Expiring soon', roles: ['owner', 'receptionist', 'trainer'],
      children: (
        <>
          <div style={{ marginBottom: 12 }}>
            <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/reports/expiring', { branchId, status: 'expiring_soon' })}>Export</Button>
            {expiring && <Text type="secondary" style={{ marginLeft: 12 }}>{expiring.count} member(s)</Text>}
          </div>
          {expiring && <Table dataSource={expiring.members} columns={expiringColumns} rowKey="_id" size="small" scroll={{ x: true }} loading={loading} pagination={{ pageSize: 20 }} />}
        </>
      ),
    },
    {
      key: 'expired', label: 'Expired', roles: ['owner', 'receptionist', 'trainer'],
      children: (
        <>
          <div style={{ marginBottom: 12 }}>
            <Button icon={<DownloadOutlined />} onClick={() => downloadCsv('/reports/expiring', { branchId, status: 'expired' })}>Export</Button>
            {expiring && <Text type="secondary" style={{ marginLeft: 12 }}>{expiring.count} member(s)</Text>}
          </div>
          {expiring && <Table dataSource={expiring.members} columns={expiringColumns} rowKey="_id" size="small" scroll={{ x: true }} loading={loading} pagination={{ pageSize: 20 }} />}
        </>
      ),
    },
  ];

  const tabItems = allTabItems.filter((t) => t.roles.includes(user.role));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Title level={3} style={{ margin: 0, flex: 1 }}>Reports</Title>
        {user.role === 'owner' && (
          <Select value={branchId} onChange={(v) => { setBranchId(v); setExpiring(null); }} style={{ width: 180 }}>
            <Select.Option value="">All branches</Select.Option>
            {branches.map((b) => <Select.Option key={b._id} value={b._id}>{b.name}</Select.Option>)}
          </Select>
        )}
      </div>
      <ErrorBox error={error} />
      <Card>
        <Tabs activeKey={tab} onChange={(k) => { setTab(k); setExpiring(null); }} items={tabItems} />
      </Card>
    </div>
  );
}
