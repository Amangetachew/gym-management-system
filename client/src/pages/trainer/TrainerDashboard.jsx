import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Row, Col, Button, Alert, Skeleton, Space } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import api, { fmtDate, fmtDateTime } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { PortalBellButton, PortalUserButton, capitalize, todayUpperLabel } from '../../components/PortalChrome.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtSessionShort(startAt) {
  if (!startAt) return null;
  const d = new Date(startAt);
  const day = DAYS[d.getDay()].slice(0, 3);
  const date = d.getDate();
  const mon = MONTHS[d.getMonth()].slice(0, 3);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${date} ${mon} · ${time}`;
}

function MemberAvatar({ name, photoUrl, size = 34 }) {
  if (photoUrl) {
    return (
      <img
        src={`/api/files/${photoUrl.split('/').pop()}`}
        alt={name || 'Member'}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
      />
    );
  }
  const initials = name ? name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase() : '?';
  return (
    <div className="member-avatar" style={{ width: size, height: size, fontSize: size * 0.34 }}>
      {initials}
    </div>
  );
}

const STATUS_PILL = {
  scheduled: 'pill-active',
  confirmed: 'pill-frozen',
  completed: 'pill-active',
  cancelled: 'pill-expired',
  no_show:   'pill-expiring',
};

export default function TrainerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () =>
    api.get('/trainer/dashboard')
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  const complete = async (sessionId) => {
    try {
      await api.post(`/trainer/sessions/${sessionId}/complete`);
      load();
    } catch (e) { setError(e.message); }
  };

  const firstName = (user?.name || 'Trainer').split(' ')[0].toUpperCase();

  if (error) return <Alert type="error" message={error} showIcon />;

  if (!data) {
    return (
      <div>
        <div className="page-title-bar">
          <div>
            <div className="page-date-label">{todayUpperLabel()}</div>
            <h1 className="page-main-title">WELCOME BACK, {firstName}</h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PortalBellButton to="/notifications" />
            <PortalUserButton />
          </div>
        </div>
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    );
  }

  const {
    totalAssigned, sessionsToday, completedThisWeek,
    todaySessions, upcomingSessions, recentCheckins, alerts,
  } = data;

  const totalAlerts = (alerts.expiringSoon || 0) + (alerts.noMembership || 0) +
    (alerts.inactive || 0) + (alerts.plansEndingSoon || 0);

  const todayDone = todaySessions.filter((s) => s.status === 'completed').length;
  const todayProgress = sessionsToday > 0 ? Math.round((todayDone / sessionsToday) * 100) : 0;

  const nextSession =
    todaySessions.find((s) => s.status === 'scheduled' || s.status === 'confirmed') ||
    upcomingSessions[0] ||
    null;

  return (
    <div>
      {/* ── Page header ──────────────────────────────── */}
      <div className="page-title-bar">
        <div>
          <div className="page-date-label">{todayUpperLabel()}</div>
          <h1 className="page-main-title">WELCOME BACK, {firstName}</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Button
            className="checkin-btn"
            icon={<PlusOutlined />}
            onClick={() => navigate('/trainer/schedule')}
          >
            Add session
          </Button>
          <PortalBellButton to="/notifications" />
          <PortalUserButton />
        </div>
      </div>

      {/* ── Dark Hero Banner ─────────────────────────── */}
      <div className="portal-hero-card">
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="portal-hero-eyebrow">Today's Coaching</span>
            <span style={{
              background: sessionsToday > 0 ? '#25532a' : '#3f3e38',
              color: sessionsToday > 0 ? '#86efac' : '#d4d2c7',
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '2px 10px',
              borderRadius: 20,
            }}>
              {sessionsToday > 0 ? `${sessionsToday} Scheduled` : 'Clear Day'}
            </span>
          </div>

          <div className="portal-hero-headline">
            {sessionsToday > 0
              ? `${sessionsToday} SESSION${sessionsToday !== 1 ? 'S' : ''} TODAY`
              : 'NO SESSIONS TODAY'}
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 10,
            flexWrap: 'wrap',
          }}>
            <span style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.55)' }}>
              Completed this week <strong style={{ color: '#fff', fontWeight: 700 }}>{completedThisWeek}</strong>
            </span>
            <span style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.88)', fontWeight: 700 }}>
              {sessionsToday > 0 ? `${todayDone} of ${sessionsToday} done today` : `${totalAssigned} assigned members`}
            </span>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 99, height: 6, width: '100%', marginBottom: 22 }}>
            <div style={{ background: '#d4ad4a', borderRadius: 99, height: 6, width: `${todayProgress}%`, transition: 'width 0.5s' }} />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="portal-hero-btn"
              onClick={() => navigate('/trainer/schedule')}
            >
              Open full schedule
            </button>
            <button
              type="button"
              className="portal-hero-btn"
              onClick={() => navigate('/trainer/members')}
            >
              View my members
            </button>
          </div>
        </div>

        {/* Right cream summary tile (mirrors Member QR card) */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div
            onClick={() => navigate('/trainer/members')}
            title="View assigned members"
            style={{
              background: '#f5f4ef',
              borderRadius: 12,
              padding: 16,
              width: 148,
              height: 148,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text)',
            }}
          >
            <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: 1.6, textTransform: 'uppercase', color: 'var(--muted)' }}>
              Assigned
            </span>
            <span className="display-font" style={{ fontSize: '3.2rem', fontWeight: 800, lineHeight: 1, margin: '6px 0 4px' }}>
              {totalAssigned}
            </span>
            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--muted)' }}>
              Active clients
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: 8 }}>
            Your coaching roster
          </div>
        </div>
      </div>

      {/* ── Three equal-height highlight cards ───────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 18, marginBottom: 22 }}>
        {/* Next session */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Next Session</div>
            {nextSession ? (
              <>
                <div
                  className="display-font"
                  style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text)', marginBottom: 6, lineHeight: 1.05 }}
                >
                  {fmtSessionShort(nextSession.startAt)}
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text)', marginBottom: 8 }}>
                  {nextSession.memberId?.fullName || nextSession.title || 'Training session'}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
                  <span className="pill pill-warm">{capitalize(nextSession.type)}</span>
                  <span className={`pill ${STATUS_PILL[nextSession.status] || 'pill-neutral'}`}>
                    {capitalize(nextSession.status)}
                  </span>
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: 22, lineHeight: 1.5 }}>
                No upcoming sessions in the next 7 days.
              </div>
            )}
          </div>
          <button
            type="button"
            className="dash-card-cta-primary"
            onClick={() => navigate('/trainer/schedule')}
          >
            Open schedule
          </button>
        </div>

        {/* This week */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Weekly Progress</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
              <span
                className="display-font"
                style={{ fontSize: '2.6rem', fontWeight: 800, color: 'var(--text)', lineHeight: 0.95 }}
              >
                {completedThisWeek}
              </span>
              <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                session{completedThisWeek !== 1 ? 's' : ''} completed
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 22 }}>
              Across {totalAssigned} assigned member{totalAssigned !== 1 ? 's' : ''}
            </div>
          </div>
          <button
            type="button"
            className="dash-card-cta-outline"
            onClick={() => navigate('/trainer/members')}
          >
            My members
          </button>
        </div>

        {/* Client alerts & plans */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Client Alerts</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
              <span
                className="display-font"
                style={{ fontSize: '2.6rem', fontWeight: 800, color: 'var(--text)', lineHeight: 0.95 }}
              >
                {totalAlerts}
              </span>
              <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                {totalAlerts === 0 ? 'all members on track' : 'need attention'}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', marginBottom: 22 }}>
              {alerts.plansEndingSoon > 0
                ? `${alerts.plansEndingSoon} workout plan(s) ending soon`
                : 'Workout plans & memberships'}
            </div>
          </div>
          <button
            type="button"
            className="dash-card-cta-outline"
            onClick={() => navigate('/trainer/plans')}
          >
            Workout plans
          </button>
        </div>
      </div>

      {/* ── Alerts strip ─────────────────────────────── */}
      {totalAlerts > 0 && (
        <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
          {alerts.expiringSoon > 0 && (
            <Col xs={24} sm={12} lg={6}>
              <Alert
                type="warning"
                showIcon
                style={{ borderRadius: 10 }}
                message={`${alerts.expiringSoon} membership(s) expiring within 7 days`}
                action={<Button size="small" onClick={() => navigate('/trainer/members')}>View</Button>}
              />
            </Col>
          )}
          {alerts.noMembership > 0 && (
            <Col xs={24} sm={12} lg={6}>
              <Alert
                type="error"
                showIcon
                style={{ borderRadius: 10 }}
                message={`${alerts.noMembership} member(s) with no active membership`}
              />
            </Col>
          )}
          {alerts.inactive > 0 && (
            <Col xs={24} sm={12} lg={6}>
              <Alert
                type="info"
                showIcon
                style={{ borderRadius: 10 }}
                message={`${alerts.inactive} member(s) absent 7+ days`}
                action={<Button size="small" onClick={() => navigate('/trainer/members')}>View</Button>}
              />
            </Col>
          )}
          {alerts.plansEndingSoon > 0 && (
            <Col xs={24} sm={12} lg={6}>
              <Alert
                type="warning"
                showIcon
                style={{ borderRadius: 10 }}
                message={`${alerts.plansEndingSoon} workout plan(s) ending soon`}
                action={<Button size="small" onClick={() => navigate('/trainer/plans')}>View</Button>}
              />
            </Col>
          )}
        </Row>
      )}

      {/* ── Detailed schedule & activity ─────────────── */}
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={14}>
          {/* Today's schedule */}
          <div className="dash-card" style={{ marginBottom: 20 }}>
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Today's schedule</div>
                <div className="dash-card-subtitle">
                  {sessionsToday} session{sessionsToday !== 1 ? 's' : ''} scheduled today
                </div>
              </div>
              <span className="dash-card-link" onClick={() => navigate('/trainer/schedule')}>
                Full schedule →
              </span>
            </div>

            {todaySessions.length === 0 ? (
              <div style={{ padding: 20, color: 'var(--muted)', fontSize: '0.85rem' }}>
                No sessions today. Enjoy the break!
              </div>
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Member / Session</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {todaySessions.map((s) => (
                    <tr key={s._id}>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {new Date(s.startAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        {' – '}
                        {new Date(s.endAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td>
                        {s.memberId ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <MemberAvatar name={s.memberId.fullName} photoUrl={s.memberId.photoUrl} />
                            <span
                              className="link"
                              onClick={() => navigate(`/trainer/members/${s.memberId._id}`)}
                            >
                              {s.memberId.fullName}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--muted)' }}>{s.title || capitalize(s.type)}</span>
                        )}
                      </td>
                      <td><span className="pill pill-warm">{capitalize(s.type)}</span></td>
                      <td>
                        <span className={`pill ${STATUS_PILL[s.status] || 'pill-neutral'}`}>
                          {capitalize(s.status)}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {(s.status === 'scheduled' || s.status === 'confirmed') && (
                          <button type="button" className="btn-renew" onClick={() => complete(s._id)}>
                            Mark done
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Upcoming next 7 days */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Upcoming (next 7 days)</div>
                <div className="dash-card-subtitle">Sessions after today</div>
              </div>
              <span className="dash-card-link" onClick={() => navigate('/trainer/schedule')}>
                Manage →
              </span>
            </div>
            {upcomingSessions.length === 0 ? (
              <div style={{ padding: 20, color: 'var(--muted)', fontSize: '0.85rem' }}>
                No upcoming sessions this week.
              </div>
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Date & Time</th>
                    <th>Member / Title</th>
                    <th>Type</th>
                  </tr>
                </thead>
                <tbody>
                  {upcomingSessions.map((s) => (
                    <tr key={s._id}>
                      <td>
                        <strong>{fmtDate(s.startAt)}</strong>{' '}
                        <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>
                          {new Date(s.startAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </td>
                      <td>{s.memberId?.fullName || s.title || '—'}</td>
                      <td><span className="pill pill-warm">{capitalize(s.type)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Col>

        <Col xs={24} lg={10}>
          {/* Recent check-ins */}
          <div className="dash-card" style={{ marginBottom: 20 }}>
            <div className="dash-card-header">
              <div>
                <div className="dash-card-title">Recent check-ins</div>
                <div className="dash-card-subtitle">Assigned members</div>
              </div>
              <span className="dash-card-link" onClick={() => navigate('/trainer/members')}>
                All members →
              </span>
            </div>
            {recentCheckins.length === 0 ? (
              <div style={{ padding: 20, color: 'var(--muted)', fontSize: '0.85rem' }}>
                No recent check-ins from your members.
              </div>
            ) : (
              <table className="dash-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Checked in</th>
                  </tr>
                </thead>
                <tbody>
                  {recentCheckins.map((c) => (
                    <tr key={c._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <MemberAvatar name={c.memberId?.fullName} photoUrl={c.memberId?.photoUrl} />
                          <span
                            className="link"
                            onClick={() => c.memberId && navigate(`/trainer/members/${c.memberId._id}`)}
                          >
                            {c.memberId?.fullName || 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>{fmtDateTime(c.scannedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Quick actions */}
          <div className="dash-card" style={{ padding: 20 }}>
            <div className="dash-card-title" style={{ marginBottom: 14 }}>Quick actions</div>
            <Space wrap size={[8, 10]}>
              <Button className="checkin-btn" icon={<PlusOutlined />} onClick={() => navigate('/trainer/schedule')}>
                Add session
              </Button>
              <Button onClick={() => navigate('/trainer/members')}>My members</Button>
              <Button onClick={() => navigate('/trainer/plans')}>Workout plans</Button>
              <Button onClick={() => navigate('/trainer/exercises')}>Exercise library</Button>
            </Space>
          </div>
        </Col>
      </Row>
    </div>
  );
}
