import React, { useEffect, useState, useRef } from 'react';
import { Card, Typography, Tag, Spin, Alert, Button } from 'antd';
import QRCode from 'qrcode';
import api, { fmtDate } from '../api.js';
import { StatusBadge } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function PortalCard() {
  const [data, setData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [error, setError] = useState('');
  const intervalRef = useRef(null);

  const loadCard = async () => {
    try {
      const r = await api.get('/me/card');
      setData(r.data);
      const url = await QRCode.toDataURL(r.data.qrPayload, { width: 260, margin: 1 });
      setQrDataUrl(url);
    } catch (e) { setError(e.message); }
  };

  useEffect(() => {
    loadCard();
    // Refresh QR every 60 seconds (token rotates every minute — MP-07)
    intervalRef.current = setInterval(loadCard, 60000);
    return () => clearInterval(intervalRef.current);
  }, []);

  if (error) return <Alert type="error" title={error} showIcon />;
  if (!data) return <div style={{ textAlign: 'center', padding: 40 }}><Spin size="large" /></div>;

  return (
    <div style={{ maxWidth: 420, margin: '0 auto', textAlign: 'center' }}>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Digital Pass</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY MEMBERSHIP CARD</h1>

      {/* Visual card */}
      <div className="card-visual" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {data.photoUrl
            ? <img src={`/api/files/${data.photoUrl.split('/').pop()}`} alt="photo"
                style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover' }} />
            : <div style={{ width: 56, height: 56, borderRadius: 10, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, color: '#fff' }}>
                {data.fullName?.[0]?.toUpperCase()}
              </div>
          }
          <div style={{ textAlign: 'left' }}>
            <div style={{ color: '#fff', fontWeight: 800, fontSize: 16 }}>{data.fullName}</div>
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>{data.memberCode}</div>
            <div style={{ marginTop: 4 }}><StatusBadge status={data.currentStatus} /></div>
          </div>
        </div>
        <div style={{ background: '#fff', borderRadius: 10, padding: 10, display: 'inline-block' }}>
          {qrDataUrl
            ? <img src={qrDataUrl} alt="QR" style={{ width: 180, height: 180, display: 'block' }} />
            : <Spin />
          }
        </div>
        <div style={{ color: 'rgba(255,255,255,0.7)', marginTop: 10, fontSize: 12 }}>
          Scan at the gym entrance · refreshes every 60s
        </div>
        {data.membershipEndDate && (
          <div style={{ color: 'rgba(255,255,255,0.6)', marginTop: 6, fontSize: 12 }}>
            Valid until {fmtDate(data.membershipEndDate)}
          </div>
        )}
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginTop: 4 }}>{data.branchName}</div>
      </div>

      <Button onClick={loadCard} size="small">Refresh QR</Button>
    </div>
  );
}
