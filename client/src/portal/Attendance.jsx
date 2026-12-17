import React, { useEffect, useState } from 'react';
import { Card, Table, Tag, Typography, Alert } from 'antd';
import api, { fmtDateTime } from '../api.js';

const { Text } = Typography;

export default function PortalAttendance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/me/attendance')
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert type="error" title={error} showIcon />;
  if (!data) return <Text type="secondary">Loading…</Text>;

  const columns = [
    { title: 'Date & Time', dataIndex: 'scannedAt', key: 'when', render: fmtDateTime },
    {
      title: 'Result', dataIndex: 'result', key: 'result',
      render: (r) => <Tag color={r === 'allowed' || r === 'exception' ? 'green' : 'orange'}>{r}</Tag>,
    },
  ];

  return (
    <div>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Attendance</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY ATTENDANCE</h1>

      <div className="portal-stat-row">
        <div className="portal-stat-cell">
          <div className="portal-stat-value" style={{ color: '#c9a84c' }}>{data.streak}</div>
          <div className="portal-stat-label">Day streak</div>
        </div>
        <div className="portal-stat-cell">
          <div className="portal-stat-value">{data.attendancePct}%</div>
          <div className="portal-stat-label">This month</div>
        </div>
        <div className="portal-stat-cell">
          <div className="portal-stat-value">{data.totalCheckins}</div>
          <div className="portal-stat-label">Total check-ins</div>
        </div>
      </div>

      <Card title="Recent check-ins">
        <Table
          dataSource={data.checkins}
          columns={columns}
          rowKey="_id"
          size="small"
          pagination={{ pageSize: 20 }}
          locale={{ emptyText: 'No check-ins yet.' }}
        />
      </Card>
    </div>
  );
}
