import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Badge } from 'antd';
import {
  HomeOutlined, ThunderboltOutlined, CalendarOutlined, LineChartOutlined,
  CreditCardOutlined, MessageOutlined, InboxOutlined,
} from '@ant-design/icons';
import api from '../api.js';
import { BrandLogo, PortalBellButton, PortalUserButton } from '../components/PortalChrome.jsx';

const { Sider, Content } = Layout;

// Matches the Member Portal sidebar: Home, My workout, Sessions, Progress, Payments, Messages, Requests
const NAV = [
  { key: '/portal',          label: 'Home',       icon: <HomeOutlined /> },
  { key: '/portal/workout',  label: 'My workout', icon: <ThunderboltOutlined /> },
  { key: '/portal/sessions', label: 'Sessions',   icon: <CalendarOutlined /> },
  { key: '/portal/progress', label: 'Progress',   icon: <LineChartOutlined /> },
  { key: '/portal/payments', label: 'Payments',   icon: <CreditCardOutlined /> },
  { key: '/portal/messages', label: 'Messages',   icon: <MessageOutlined /> },
  { key: '/portal/requests', label: 'Requests',   icon: <InboxOutlined /> },
];

export default function PortalLayout({ children, pendingRequests: controlledPending }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [fetchedPending, setFetchedPending] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);

  useEffect(() => {
    let alive = true;
    const loadCounts = async () => {
      try {
        const r = await api.get('/me/home');
        if (!alive) return;
        setFetchedPending(r.data.pendingRequests || 0);
        setUnreadNotifs(r.data.unreadNotifs || 0);
      } catch { /* ignore */ }
    };
    loadCounts();
    return () => { alive = false; };
  }, [location.pathname]);

  const pendingRequests = controlledPending !== undefined ? controlledPending : fetchedPending;

  const selectedKey = (() => {
    if (location.pathname === '/portal') return '/portal';
    return NAV.find((n) => n.key !== '/portal' && location.pathname.startsWith(n.key))?.key || '/portal';
  })();

  const isDashboard = location.pathname === '/portal';

  // Add gold circular badge to Requests if there are pending ones
  const navItems = NAV.map((n) => {
    if (n.key === '/portal/requests' && pendingRequests > 0) {
      return {
        ...n,
        label: (
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <span>{n.label}</span>
            <Badge
              count={pendingRequests}
              size="small"
              style={{
                backgroundColor: '#d4ad4a',
                color: '#14130f',
                fontWeight: 800,
                boxShadow: 'none',
              }}
            />
          </span>
        ),
      };
    }
    return n;
  });

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--page-bg)' }}>
      {/* ── Fixed non-scrollable Sidebar ───────────────── */}
      <Sider
        className="portal-sider"
        width={210}
        style={{
          background: '#14130f',
          position: 'fixed',
          top: 0, left: 0,
          height: '100vh',
          overflow: 'hidden',
          zIndex: 100,
        }}
        breakpoint="lg"
        collapsedWidth={0}
        onCollapse={(c) => setCollapsed(c)}
      >
        <BrandLogo subtitle="Member Portal" />

        <div className="sidebar-nav-wrap" style={{ paddingTop: 4 }}>
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[selectedKey]}
            onClick={({ key }) => navigate(key)}
            items={navItems}
          />
        </div>
      </Sider>

      {/* ── Main area ─────────────────────────────────── */}
      <Layout style={{ marginLeft: collapsed ? 0 : 210, background: 'var(--page-bg)', transition: 'margin-left 0.2s' }}>
        {!isDashboard && (
          <div className="portal-sub-header">
            <PortalBellButton to="/portal/notifications" count={unreadNotifs} />
            <PortalUserButton isMember />
          </div>
        )}

        <Content className="page-content" style={!isDashboard ? { paddingTop: 12 } : undefined}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
