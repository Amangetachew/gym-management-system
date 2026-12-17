import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Row, Col, Button, Alert, Skeleton } from 'antd';
import { QrcodeOutlined } from '@ant-design/icons';
import api, { fmt, fmtDate } from '../api.js';
import { useAuth } from '../auth.jsx';
import { PortalBellButton, PortalUserButton, todayUpperLabel } from '../components/PortalChrome.jsx';

// Month names for KPI labels
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Member initial avatar
function MemberAvatar({ name, size = 34 }) {
  const initials = name ? name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '?';
  return (
    <div className="member-avatar" style={{ width: size, height: size, fontSize: size * 0.32 }}>
      {initials}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [branchFilter, setBranchFilter] = useState('all'); // 'all' | branch._id
  const [data, setData] = useState(null);
  const [branches, setBranches] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [checkins, setCheckins] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    Promise.all([
      api.get('/branches').catch(() => ({ data: { branches: [] } })),
      api.get('/reports/dashboard', { params: { branchId: branchFilter === 'all' ? undefined : branchFilter } }),
      api.get('/reports/expiring', { params: { status: 'expiring_soon', branchId: branchFilter === 'all' ? undefined : branchFilter } }).catch(() => ({ data: { members: [] } })),
      api.get('/checkin/list').catch(() => ({ data: { rows: [] } })),
    ]).then(([bRes, dRes, eRes, cRes]) => {
      setBranches(bRes.data.branches || []);
      setData(dRes.data);
      setExpiring(eRes.data.members || []);
      setCheckins(cRes.data.rows || []);
    }).catch((e) => setError(e.message));
  }, [branchFilter]);

  if (error) return <Alert type="error" message={error} showIcon />;

  const kpi = data?.kpi;
  const firstName = (user?.name || 'Team').split(' ')[0].toUpperCase();

  // Branch name helper
  const branchName = (id) => branches.find((b) => String(b._id) === String(id))?.name || '—';

  // Status pill
  const StatusPill = ({ status, endDate }) => {
    if (status === 'expiring_soon') {
      const days = endDate ? Math.ceil((new Date(endDate) - Date.now()) / 86400000) : 0;
      return <span className="pill pill-expiring">Ends in {days} day{days !== 1 ? 's' : ''}</span>;
    }
    if (status === 'active')   return <span className="pill pill-active">Active</span>;
    if (status === 'expired')  return <span className="pill pill-expired">Expired</span>;
    if (status === 'frozen')   return <span className="pill pill-frozen">Frozen</span>;
    return <span className="pill">{status}</span>;
  };

  return (
    <div>
      {/* ── Page title bar ──────────────────────────────── */}
      <div className="page-title-bar">
        <div>
          <div className="page-date-label">{todayUpperLabel()}</div>
          <h1 className="page-main-title">WELCOME BACK, {firstName}</h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Branch filter toggle */}
          {user?.role === 'owner' && branches.length > 0 && (
            <div className="branch-toggle">
              <button
                className={`branch-btn ${branchFilter === 'all' ? 'active' : ''}`}
                onClick={() => setBranchFilter('all')}
              >
                All branches
              </button>
              {branches.map((b) => (
                <button
                  key={b._id}
                  className={`branch-btn ${branchFilter === String(b._id) ? 'active' : ''}`}
                  onClick={() => setBranchFilter(String(b._id))}
                >
                  {b.code}
                </button>
              ))}
            </div>
          )}

          {/* Check-in button */}
          <Button
            className="checkin-btn"
            icon={<QrcodeOutlined />}
            onClick={() => navigate('/checkin')}
          >
            Check in a member
          </Button>

          <PortalBellButton to="/notifications" />
          <PortalUserButton />
        </div>
      </div>

      {user?.mustChangePassword && (
        <Alert
          type="warning" showIcon style={{ marginBottom: 16 }}
          message="You are using a temporary password. Change it from the user menu (top right)."
        />
      )}

      {/* ── KPI stat row ────────────────────────────────── */}
      <div className="stat-row">
        {kpi ? (
          <>
            <div className="stat-cell">
              <div className="stat-cell-label">Active members</div>
              <div className="stat-cell-value">{kpi.activeMembers}</div>
              <div className="stat-cell-sub">
                {branchFilter === 'all' && branches.length > 1 ? 'Across all branches' : 'Currently active'}
              </div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">Frozen</div>
              <div className="stat-cell-value">{kpi.frozenMembers}</div>
              <div className="stat-cell-sub">Memberships on hold</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">Expiring soon</div>
              <div className="stat-cell-value">{kpi.expiringSoon}</div>
              {kpi.expiringSoon > 0 && <span className="stat-cell-tag">Follow up</span>}
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">Check-ins today</div>
              <div className="stat-cell-value">{kpi.todayCheckins}</div>
              <div className="stat-cell-sub">So far today</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">New this month</div>
              <div className="stat-cell-value">{kpi.newThisMonth}</div>
              <div className="stat-cell-sub">Joined since 1 {MONTHS[new Date().getMonth()].slice(0,3)}</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell-label">Expired this month</div>
              <div className="stat-cell-value">{kpi.expiredThisMonth}</div>
              <div className="stat-cell-sub">Since 1 {MONTHS[new Date().getMonth()].slice(0,3)}</div>
            </div>
          </>
        ) : (
          [...Array(6)].map((_, i) => (
            <div key={i} className="stat-cell">
              <Skeleton active paragraph={false} title={{ width: 60 }} />
            </div>
          ))
        )}
      </div>

      {/* ── Main content row ────────────────────────────── */}
      <Row gutter={20}>
        {/* Left column */}
        <Col xs={24} lg={16}>

          {/* Expiring soon table */}
          <div className="dash-card" style={{ marginBottom: 20 }}>
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Expiring soon</div>
                <div className="dash-card-subtitle">
                  Memberships ending in the next {user?.settings?.expiringSoonDays || 7} days
                </div>
              </div>
              <span className="dash-card-link" onClick={() => navigate('/reports/expiring')}>
                All members →
              </span>
            </div>
            {expiring.length === 0 && !data ? (
              <div style={{ padding: 20 }}><Skeleton active paragraph={{ rows: 2 }} /></div>
            ) : expiring.length === 0 ? (
              <div style={{ padding: '20px', color: 'var(--muted)', fontSize: '0.85rem' }}>
                No memberships expiring soon.
              </div>
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Plan</th>
                    <th>Branch</th>
                    <th>Ends</th>
                    <th>Follow up</th>
                  </tr>
                </thead>
                <tbody>
                  {expiring.slice(0, 8).map((m) => {
                    const daysLeft = m.membershipEndDate
                      ? Math.ceil((new Date(m.membershipEndDate) - Date.now()) / 86400000)
                      : 0;
                    return (
                      <tr key={m._id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <MemberAvatar name={m.fullName} />
                            <span
                              className="link"
                              style={{ fontWeight: 600 }}
                              onClick={() => navigate(`/members/${m._id}`)}
                            >
                              {m.fullName}
                            </span>
                          </div>
                        </td>
                        <td>{m.currentSubscriptionId?.planName || '—'}</td>
                        <td>{branchName(m.branchId?._id || m.branchId)}</td>
                        <td>
                          <strong>{fmtDate(m.membershipEndDate)}</strong>
                          <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>
                            in {daysLeft} day{daysLeft !== 1 ? 's' : ''}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn-message"
                              onClick={() => navigate(`/members/${m._id}`)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="btn-renew"
                              onClick={() => navigate(`/members/${m._id}`)}
                            >
                              Renew
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Checked in today table */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Checked in today</div>
                <div className="dash-card-subtitle">
                  {kpi?.todayCheckins || 0} check-in{kpi?.todayCheckins !== 1 ? 's' : ''} so far
                </div>
              </div>
              <span className="dash-card-link" onClick={() => navigate('/checkin')}>
                Full attendance →
              </span>
            </div>
            {checkins.length === 0 && !data ? (
              <div style={{ padding: 20 }}><Skeleton active paragraph={{ rows: 3 }} /></div>
            ) : checkins.length === 0 ? (
              <div style={{ padding: '20px', color: 'var(--muted)', fontSize: '0.85rem' }}>
                No check-ins yet today.
              </div>
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Time</th>
                    <th>Branch</th>
                    <th>Membership</th>
                  </tr>
                </thead>
                <tbody>
                  {checkins
                    .filter((c) => c.result === 'allowed' || c.result === 'exception')
                    .slice(0, 10)
                    .map((c) => (
                      <tr key={c._id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <MemberAvatar name={c.memberId?.fullName || c.memberCode} />
                            {c.memberId ? (
                              <span
                                className="link"
                                onClick={() => navigate(`/members/${c.memberId._id}`)}
                              >
                                {c.memberId.fullName}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--muted)' }}>{c.memberCode}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          {new Date(c.scannedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td>{branchName(c.branchId)}</td>
                        <td>
                          {c.memberId ? (
                            <StatusPill
                              status={c.memberId.currentStatus}
                              endDate={c.memberId.membershipEndDate}
                            />
                          ) : (
                            <span className="pill pill-expired">Unknown</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </div>
        </Col>

        {/* Right column — revenue */}
        {user?.role !== 'trainer' && (
          <Col xs={24} lg={8}>
            <div className="revenue-card">
              <div>
                <div className="revenue-card-label">
                  Revenue · {MONTHS[new Date().getMonth()]}
                </div>
                {kpi ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 8 }}>
                      <span className="revenue-card-amount">
                        {fmt(kpi.incomeMonth.total).replace(/\.00$/, '')}
                      </span>
                      <span className="revenue-card-currency">ETB</span>
                    </div>
                    <div className="revenue-card-sub">Income this month</div>

                    <div className="revenue-breakdown" style={{ marginTop: 22 }}>
                      <div className="revenue-breakdown-item">
                        <div className="revenue-breakdown-label">Income today</div>
                        <div className="revenue-breakdown-value">
                          {fmt(kpi.incomeToday.total)} <span style={{ fontSize: '0.7rem', opacity: 0.5 }}>ETB</span>
                        </div>
                      </div>
                    </div>

                    <div className="revenue-breakdown">
                      <div className="revenue-breakdown-item">
                        <div className="revenue-breakdown-label">Cash</div>
                        <div className="revenue-breakdown-value">{fmt(kpi.incomeToday.cash)}</div>
                      </div>
                      <div className="revenue-breakdown-item">
                        <div className="revenue-breakdown-label">Transfer</div>
                        <div className="revenue-breakdown-value">{fmt(kpi.incomeToday.transfer)}</div>
                      </div>
                      <div className="revenue-breakdown-item">
                        <div className="revenue-breakdown-label">Transactions</div>
                        <div className="revenue-breakdown-value">{kpi.incomeToday.count}</div>
                      </div>
                    </div>
                  </>
                ) : (
                  <Skeleton active paragraph={{ rows: 4 }} />
                )}
              </div>

              <div style={{ marginTop: 24 }}>
                <button
                  type="button"
                  className="portal-hero-btn"
                  onClick={() => navigate('/reports')}
                >
                  View income reports
                </button>
              </div>
            </div>
          </Col>
        )}
      </Row>
    </div>
  );
}
