import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Skeleton, Spin } from 'antd';
import QRCode from 'qrcode';
import api, { fmtDate } from '../api.js';
import { PortalBellButton, PortalUserButton, capitalize, todayUpperLabel } from '../components/PortalChrome.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtNextSession(startAt) {
  if (!startAt) return null;
  const d = new Date(startAt);
  const day = DAYS[d.getDay()].slice(0, 3);
  const date = d.getDate();
  const mon = MONTHS[d.getMonth()].slice(0, 3);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day} ${date} ${mon} · ${time}`;
}

const HERO_STATUS = {
  active:        { bg: '#25532a', color: '#86efac', label: 'Active' },
  expiring_soon: { bg: '#7a5c00', color: '#fde68a', label: 'Expiring soon' },
  frozen:        { bg: '#1e3a5f', color: '#93c5fd', label: 'Frozen' },
  expired:       { bg: '#691c1c', color: '#fca5a5', label: 'Expired' },
  none:          { bg: '#3f3e38', color: '#d4d2c7', label: 'Inactive' },
};

export default function PortalHome() {
  const [data, setData]   = useState(null);
  const [qrUrl, setQrUrl] = useState('');
  const [error, setError] = useState('');
  const navigate          = useNavigate();
  const qrInterval        = useRef(null);

  const loadQr = async (payload) => {
    try {
      const url = await QRCode.toDataURL(payload, { width: 160, margin: 1, color: { dark: '#14130f', light: '#f5f4ef' } });
      setQrUrl(url);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    api.get('/me/home')
      .then((r) => {
        setData(r.data);
        loadQr(r.data.qrPayload);
        qrInterval.current = setInterval(() => {
          api.get('/me/card').then((cr) => loadQr(cr.data.qrPayload)).catch(() => {});
        }, 60000);
      })
      .catch((e) => setError(e.message));
    return () => clearInterval(qrInterval.current);
  }, []);

  if (error) return <Alert type="error" message={error} showIcon />;

  if (!data) {
    return (
      <div>
        <div className="page-title-bar">
          <div>
            <div className="page-date-label">{todayUpperLabel()}</div>
            <Skeleton.Input active style={{ width: 280, height: 38 }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PortalBellButton to="/portal/notifications" />
            <PortalUserButton isMember />
          </div>
        </div>
        <Skeleton active paragraph={{ rows: 6 }} />
      </div>
    );
  }

  const { member, subscription, nextSession, activePlan, alerts, pendingRequests, unreadNotifs } = data;
  const firstName = member.fullName.split(' ')[0].toUpperCase();
  const daysLeft = Math.max(0, subscription?.daysLeft ?? 0);
  const totalDays = subscription?.startDate && subscription?.endDate
    ? Math.max(1, Math.round((new Date(subscription.endDate) - new Date(subscription.startDate)) / 86400000) + 1)
    : 30;
  const progress = subscription ? Math.min(100, Math.max(0, Math.round((daysLeft / totalDays) * 100))) : 0;
  const statusInfo = HERO_STATUS[member.currentStatus] || HERO_STATUS.none;

  return (
    <div>
      {/* ── Page header with inline bell & user menu ─── */}
      <div className="page-title-bar">
        <div>
          <div className="page-date-label">{todayUpperLabel()}</div>
          <h1 className="page-main-title">WELCOME BACK, {firstName}</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <PortalBellButton to="/portal/notifications" count={unreadNotifs} />
          <PortalUserButton isMember />
        </div>
      </div>

      {/* Alerts (expiring, frozen, etc.) */}
      {alerts.map((a, i) => (
        <Alert key={i} type={a.type} message={a.msg} showIcon style={{ marginBottom: 14, borderRadius: 10 }} />
      ))}

      {/* ── Membership hero card ─────────────────────── */}
      <div className="portal-hero-card">
        {/* Left: plan details */}
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="portal-hero-eyebrow">Membership</span>
            {subscription && (
              <span style={{
                background: statusInfo.bg,
                color: statusInfo.color,
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '2px 10px',
                borderRadius: 20,
              }}>
                {statusInfo.label}
              </span>
            )}
          </div>

          {subscription ? (
            <>
              <div className="portal-hero-headline">{subscription.planName}</div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 10,
                flexWrap: 'wrap',
              }}>
                <span style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.55)' }}>
                  Expires <strong style={{ color: '#fff', fontWeight: 700 }}>{fmtDate(subscription.endDate)}</strong>
                </span>
                <span style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.88)', fontWeight: 700 }}>
                  {daysLeft} day{daysLeft !== 1 ? 's' : ''} left
                </span>
              </div>

              <div style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 99, height: 6, width: '100%', marginBottom: 22 }}>
                <div style={{ background: '#d4ad4a', borderRadius: 99, height: 6, width: `${progress}%`, transition: 'width 0.5s' }} />
              </div>

              <button
                type="button"
                className="portal-hero-btn"
                onClick={() => navigate('/portal/membership')}
              >
                View membership details
              </button>
            </>
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.55)', marginTop: 14, fontSize: '0.9rem' }}>
              No active membership. Visit the front desk or submit a renewal request.
            </div>
          )}
        </div>

        {/* Right: QR code */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div
            onClick={() => navigate('/portal/card')}
            title="Open full membership card"
            style={{
              background: '#f5f4ef',
              borderRadius: 12,
              padding: 12,
              width: 148,
              height: 148,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {qrUrl ? (
              <img src={qrUrl} alt="Check-in QR code" style={{ width: 124, height: 124, display: 'block', borderRadius: 6 }} />
            ) : (
              <Spin />
            )}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: 8 }}>
            Show this at the front desk
          </div>
        </div>
      </div>

      {/* ── Three equal-height info cards ─────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 18 }}>
        {/* Today's workout */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Today's Workout</div>
            {activePlan ? (
              <>
                <div style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
                  {activePlan.name}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 22 }}>
                  Goal: {(activePlan.goal || 'general fitness').replace(/_/g, ' ')}
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: 22, lineHeight: 1.5 }}>
                No active workout plan. Ask your trainer to assign one.
              </div>
            )}
          </div>
          <button
            type="button"
            className="dash-card-cta-primary"
            onClick={() => navigate('/portal/workout')}
          >
            Open workout
          </button>
        </div>

        {/* Next session */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Next Session</div>
            {nextSession ? (
              <>
                <div
                  className="display-font"
                  style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--text)', marginBottom: 10, lineHeight: 1.05 }}
                >
                  {fmtNextSession(nextSession.startAt)}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 22 }}>
                  <span className="pill pill-warm">{capitalize(nextSession.type)}</span>
                  <span className="pill pill-active">{capitalize(nextSession.status)}</span>
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.85rem', color: 'var(--muted)', marginBottom: 22, lineHeight: 1.5 }}>
                No upcoming sessions scheduled.
              </div>
            )}
          </div>
          <button
            type="button"
            className="dash-card-cta-outline"
            onClick={() => navigate('/portal/sessions')}
          >
            All sessions
          </button>
        </div>

        {/* Requests */}
        <div className="dash-card-equal">
          <div>
            <div className="dash-card-eyebrow">Requests</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 22 }}>
              <span
                className="display-font"
                style={{ fontSize: '2.6rem', fontWeight: 800, color: 'var(--text)', lineHeight: 0.95 }}
              >
                {pendingRequests}
              </span>
              <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                {pendingRequests === 0 ? 'no pending requests' : 'waiting for review'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="dash-card-cta-outline"
            onClick={() => navigate('/portal/requests')}
          >
            My requests
          </button>
        </div>
      </div>
    </div>
  );
}
