import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Badge } from 'antd';
import {
  DashboardOutlined, QrcodeOutlined, TeamOutlined, DollarOutlined,
  BarChartOutlined, AppstoreOutlined, UserOutlined, BranchesOutlined,
  AuditOutlined, CalendarOutlined, ThunderboltOutlined, InboxOutlined, MessageOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth.jsx';
import api from '../api.js';
import { BrandLogo, PortalBellButton, PortalUserButton } from './PortalChrome.jsx';

const { Sider, Content } = Layout;

const NAV_SECTIONS = [
  {
    label: 'Daily Operations',
    items: [
      { key: '/',        label: 'Dashboard', icon: <DashboardOutlined />, roles: ['owner','receptionist'] },
      { key: '/checkin', label: 'Check-in',  icon: <QrcodeOutlined />,   roles: ['owner','receptionist'] },
      { key: '/members', label: 'Members',   icon: <TeamOutlined />,     roles: ['owner','receptionist'] },
      { key: '/plans',   label: 'Plans',     icon: <AppstoreOutlined />, roles: ['owner','receptionist'] },
    ],
  },
  {
    label: 'Business',
    items: [
      { key: '/payments', label: 'Payments',  icon: <DollarOutlined />,   roles: ['owner','receptionist'] },
      { key: '/requests', label: 'Requests',  icon: <InboxOutlined />,    roles: ['owner','receptionist'] },
      { key: '/reports',  label: 'Reports',   icon: <BarChartOutlined />, roles: ['owner','receptionist','trainer'] },
      { key: '/staff',    label: 'Staff',     icon: <UserOutlined />,     roles: ['owner'] },
      { key: '/branches', label: 'Branches',  icon: <BranchesOutlined />, roles: ['owner'] },
      { key: '/audit',    label: 'Audit log', icon: <AuditOutlined />,    roles: ['owner'] },
    ],
  },
  {
    label: 'Trainer',
    items: [
      { key: '/trainer',           label: 'Home',          icon: <DashboardOutlined />,   roles: ['trainer'] },
      { key: '/trainer/schedule',  label: 'My Schedule',   icon: <CalendarOutlined />,    roles: ['trainer'] },
      { key: '/trainer/members',   label: 'My Members',    icon: <TeamOutlined />,        roles: ['trainer'] },
      { key: '/trainer/plans',     label: 'Workout Plans', icon: <ThunderboltOutlined />, roles: ['trainer'] },
      { key: '/trainer/exercises', label: 'Exercises',     icon: <AppstoreOutlined />,    roles: ['trainer'] },
      { key: '/trainer/messages',  label: 'Messages',      icon: <MessageOutlined />,     roles: ['trainer'] },
    ],
  },
];

const PORTAL_SUBTITLE = {
  owner: 'Owner Portal',
  receptionist: 'Staff Portal',
  trainer: 'Trainer Portal',
};

export default function AppLayout({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    if (['owner', 'receptionist'].includes(user.role)) {
      api.get('/reception/requests', { params: { status: 'pending' } })
        .then((r) => { if (alive) setPendingRequests(r.data.pendingCount || 0); })
        .catch(() => {});
    }
    if (user.role === 'trainer') {
      api.get('/trainer/messages/threads')
        .then((r) => { if (alive) setUnreadMessages(r.data.totalUnread || 0); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [user?.role, location.pathname]);

  const selectedKey = (() => {
    if (location.pathname === '/') return '/';
    const all = NAV_SECTIONS.flatMap((s) => s.items);
    const sorted = [...all].sort((a, b) => b.key.length - a.key.length);
    return sorted.find((i) => i.key !== '/' && location.pathname.startsWith(i.key))?.key || '/';
  })();

  const isDashboard = location.pathname === '/' || location.pathname === '/trainer';
  const subtitle = PORTAL_SUBTITLE[user?.role] || 'Management';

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
        <BrandLogo subtitle={subtitle} />

        {/* Nav — all modules visible with zero scroll */}
        <div className="sidebar-nav-wrap">
          {NAV_SECTIONS.map((section) => {
            const visible = section.items.filter((i) => i.roles.includes(user?.role));
            if (!visible.length) return null;
            return (
              <div key={section.label}>
                {!(user?.role === 'trainer' && section.label === 'Trainer') && (
                  <div className="nav-section-label">{section.label}</div>
                )}
                <Menu
                  theme="dark"
                  mode="inline"
                  selectedKeys={[selectedKey]}
                  onClick={({ key }) => navigate(key)}
                  items={visible.map((n) => {
                    const badgeCount =
                      n.key === '/requests' ? pendingRequests :
                      n.key === '/trainer/messages' ? unreadMessages : 0;
                    if (badgeCount > 0) {
                      return {
                        key: n.key,
                        icon: n.icon,
                        label: (
                          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                            <span>{n.label}</span>
                            <Badge
                              count={badgeCount}
                              size="small"
                              style={{ backgroundColor: '#d4ad4a', color: '#14130f', fontWeight: 800, boxShadow: 'none' }}
                            />
                          </span>
                        ),
                      };
                    }
                    return { key: n.key, label: n.label, icon: n.icon };
                  })}
                  style={user?.role === 'trainer' && section.label === 'Trainer' ? { marginTop: 4 } : undefined}
                />
              </div>
            );
          })}
        </div>
      </Sider>

      {/* ── Main ─────────────────────────────────────── */}
      <Layout style={{ marginLeft: collapsed ? 0 : 210, background: 'var(--page-bg)', transition: 'margin-left 0.2s' }}>
        {!isDashboard && (
          <div className="portal-sub-header">
            <PortalBellButton to="/notifications" />
            <PortalUserButton />
          </div>
        )}

        <Content className="page-content" style={!isDashboard ? { paddingTop: 12 } : undefined}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
