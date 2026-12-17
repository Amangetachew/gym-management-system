import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import api from '../api.js';

export default function Bell() {
  const [count, setCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await api.get('/notifications/unread-count');
        if (alive) setCount(r.data.count);
      } catch { /* ignore */ }
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  return (
    <Badge count={count} size="small">
      <Button icon={<BellOutlined />} onClick={() => navigate('/notifications')} title="Notifications" />
    </Badge>
  );
}
