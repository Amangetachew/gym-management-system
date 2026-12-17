import React, { useEffect, useState } from 'react';
import { Card, Form, Input, Select, Button, Space, Typography, Alert, Divider, Upload, Avatar } from 'antd';
import { UploadOutlined, KeyOutlined } from '@ant-design/icons';
import api, { fmtDate } from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;

export default function PortalProfile() {
  const [data, setData] = useState(null);
  const [form] = Form.useForm();
  const [pwdForm] = Form.useForm();
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => {
    api.get('/me/profile').then((r) => {
      setData(r.data);
      const p = r.data.profile;
      form.setFieldsValue({
        phone: p.phone,
        emergencyName: p.emergencyName,
        emergencyPhone: p.emergencyPhone,
        dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '',
        gender: p.gender || '',
        language: r.data.preferences?.language || 'en',
      });
    }).catch((e) => setError(e.message));
  }, []);

  const save = async (v) => {
    setBusy(true); setError(''); setOk('');
    try { await api.put('/me/profile', v); setOk('Profile updated.'); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  const changePwd = async (v) => {
    setPwdBusy(true); setError(''); setOk('');
    try {
      await api.post('/auth/change-password', { currentPassword: v.current, newPassword: v.newPwd });
      setOk('Password changed successfully.');
      pwdForm.resetFields();
    } catch (e) { setError(e.message); }
    finally { setPwdBusy(false); }
  };

  const onPhoto = async (file) => {
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
      const max = 512;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      const fd = new FormData();
      fd.append('photo', new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
      await api.post('/me/photo', fd);
      setOk('Photo updated.');
    } catch (e) { setError(e.message); }
    return false;
  };

  if (!data) return <Text type="secondary">Loading…</Text>;
  const p = data.profile;

  return (
    <div style={{ maxWidth: 560 }}>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Account</div>
      <h1 className="page-main-title" style={{ marginBottom: 24 }}>MY PROFILE</h1>
      {error && <ErrorBox error={error} />}
      {ok && <Alert type="success" title={ok} showIcon style={{ marginBottom: 12 }} closable onClose={() => setOk('')} />}

      {/* Photo */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {p.photoUrl
            ? <Avatar size={72} src={`/api/files/${p.photoUrl.split('/').pop()}`} style={{ borderRadius: 10 }} />
            : <Avatar size={72} style={{ background: '#e67e22', fontSize: 28, borderRadius: 10 }}>{p.fullName?.[0]}</Avatar>
          }
          <div>
            <Text strong style={{ fontSize: 16 }}>{p.fullName}</Text>
            <div><Text type="secondary">{p.memberCode} · {p.branchName}</Text></div>
            <div><Text type="secondary">Joined {fmtDate(p.joinDate)}</Text></div>
            <Upload beforeUpload={onPhoto} showUploadList={false} accept="image/*" style={{ marginTop: 8 }}>
              <Button size="small" icon={<UploadOutlined />}>Update photo</Button>
            </Upload>
          </div>
        </div>
      </Card>

      {/* Edit form */}
      <Card title="Edit contact info" style={{ marginBottom: 16 }}>
        <Form form={form} layout="vertical" onFinish={save}>
          <Form.Item label="Phone" name="phone"><Input placeholder="09…" /></Form.Item>
          <Form.Item label="Emergency contact name" name="emergencyName"><Input /></Form.Item>
          <Form.Item label="Emergency contact phone" name="emergencyPhone"><Input placeholder="09…" /></Form.Item>
          <Form.Item label="Date of birth" name="dateOfBirth"><Input type="date" /></Form.Item>
          <Form.Item label="Gender" name="gender">
            <Select allowClear placeholder="Select…">
              <Select.Option value="male">Male</Select.Option>
              <Select.Option value="female">Female</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="Language" name="language">
            <Select>
              <Select.Option value="en">English</Select.Option>
              <Select.Option value="am">አማርኛ</Select.Option>
            </Select>
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={busy}>Save changes</Button>
        </Form>
      </Card>

      {/* Change password */}
      <Card title={<Space><KeyOutlined />Change password</Space>}>
        <Form form={pwdForm} layout="vertical" onFinish={changePwd}>
          <Form.Item label="Current password" name="current" rules={[{ required: true }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item label="New password (min 8 chars)" name="newPwd"
            rules={[{ required: true }, { min: 8, message: 'At least 8 characters' }]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={pwdBusy}>Change password</Button>
        </Form>
      </Card>
    </div>
  );
}
