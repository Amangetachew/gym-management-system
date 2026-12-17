import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Form, Input, Button, Typography, Alert, Divider } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useAuth } from '../auth.jsx';

const { Title, Text } = Typography;

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (values) => {
    setError('');
    setBusy(true);
    try {
      await login(values.identifier, values.password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    /* Full-screen background layer */
    <div style={{
      minHeight: '100vh',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    }}>

      {/* Background image — fills entire page */}
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: 'url(/gym-bg.png)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        filter: 'brightness(0.55)',
        zIndex: 0,
      }} />

      {/* Dark purple overlay on top of image */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(135deg, rgba(26,16,53,0.72) 0%, rgba(0,0,0,0.60) 100%)',
        zIndex: 1,
      }} />

      {/* Centered frosted-glass card */}
      <div style={{
        position: 'relative',
        zIndex: 2,
        width: '100%',
        maxWidth: 420,
        margin: '0 16px',
        background: 'rgba(255,255,255,0.10)',
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        borderRadius: 20,
        border: '1px solid rgba(255,255,255,0.18)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
        padding: '44px 40px 36px',
      }}>

        {/* Gym name header */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{
            width: 56, height: 56,
            background: 'linear-gradient(135deg,#6c47ff,#9b59b6)',
            borderRadius: 16,
            margin: '0 auto 16px',
            boxShadow: '0 6px 20px rgba(108,71,255,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            {/* Simple barbell icon using text — no emoji */}
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
              <rect x="2"  y="10" width="3"  height="4" rx="1" fill="white"/>
              <rect x="19" y="10" width="3"  height="4" rx="1" fill="white"/>
              <rect x="4"  y="8"  width="3"  height="8" rx="1" fill="white"/>
              <rect x="17" y="8"  width="3"  height="8" rx="1" fill="white"/>
              <rect x="7"  y="11" width="10" height="2" rx="1" fill="white"/>
            </svg>
          </div>
          <Title level={3} style={{ margin: 0, color: '#fff', fontWeight: 800 }}>Kings Gym</Title>
          <Text style={{ color: 'rgba(255,255,255,0.60)', fontSize: 13 }}>
            Management System
          </Text>
        </div>

        {error && (
          <Alert
            type="error"
            message={error}
            showIcon
            style={{ marginBottom: 20, borderRadius: 8, background: 'rgba(229,57,53,0.15)', border: '1px solid rgba(229,57,53,0.4)', color: '#fff' }}
          />
        )}

        <Form layout="vertical" onFinish={submit} autoComplete="off" size="large">
          <Form.Item
            name="identifier"
            rules={[{ required: true, message: 'Required' }]}
            style={{ marginBottom: 16 }}
          >
            <Input
              className="login-glass-input"
              prefix={<UserOutlined style={{ color: 'rgba(255,255,255,0.5)' }} />}
              placeholder="Phone number or email"
              autoFocus
              style={{
                borderRadius: 10,
                height: 48,
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.22)',
                color: '#fff',
              }}
            />
          </Form.Item>

          <Form.Item
            name="password"
            rules={[{ required: true, message: 'Required' }]}
            style={{ marginBottom: 24 }}
          >
            <Input.Password
              className="login-glass-input"
              prefix={<LockOutlined style={{ color: 'rgba(255,255,255,0.5)' }} />}
              placeholder="Password"
              style={{
                borderRadius: 10,
                height: 48,
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.22)',
                color: '#fff',
              }}
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            block
            loading={busy}
            style={{
              height: 50,
              borderRadius: 12,
              fontSize: 15,
              fontWeight: 700,
              background: 'linear-gradient(135deg,#6c47ff,#9b59b6)',
              border: 'none',
              boxShadow: '0 6px 20px rgba(108,71,255,0.55)',
              letterSpacing: '0.4px',
            }}
          >
            Sign in
          </Button>
        </Form>

        <Divider style={{ borderColor: 'rgba(255,255,255,0.15)', margin: '24px 0 18px' }} />

        <Text style={{ display: 'block', textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.7 }}>
          Forgot your password? Contact the gym owner to reset it.
        </Text>

        {/* Demo accounts */}
        <div style={{
          marginTop: 20,
          padding: '12px 14px',
          background: 'rgba(108,71,255,0.15)',
          borderRadius: 10,
          border: '1px solid rgba(108,71,255,0.3)',
        }}>
          <Text style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', display: 'block', marginBottom: 8, fontWeight: 700, letterSpacing: 1 }}>
            DEMO ACCOUNTS
          </Text>
          {[
            ['Owner',        'owner@kingsgym.et',   'Owner@123'],
            ['Receptionist', 'recep1@kingsgym.et',  'Staff@123'],
            ['Trainer',      'trainer1@kingsgym.et', 'Trainer@123'],
          ].map(([role, email, pwd]) => (
            <div key={role} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, marginBottom: 3, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: '#a78bfa', minWidth: 86 }}>{role}</span>
              <span style={{ color: 'rgba(255,255,255,0.55)', flex: 1 }}>{email}</span>
              <span style={{ fontFamily: 'monospace', background: 'rgba(108,71,255,0.3)', color: '#c4b5fd', padding: '1px 7px', borderRadius: 5 }}>{pwd}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
