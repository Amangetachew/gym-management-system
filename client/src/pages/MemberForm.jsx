import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Form, Input, Select, Button, Card, Upload, Space, Typography, Row, Col } from 'antd';
import { UploadOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import api from '../api.js';
import { ErrorBox } from '../components/ui.jsx';

const { Title, Text } = Typography;
const { TextArea } = Input;

export default function MemberForm() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [photoFile, setPhotoFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (editing) {
      api.get(`/members/${id}`).then((r) => {
        const m = r.data.member;
        form.setFieldsValue({
          fullName: m.fullName, phone: m.phone, idNumber: m.idNumber,
          dateOfBirth: m.dateOfBirth ? m.dateOfBirth.slice(0, 10) : '',
          gender: m.gender || '', emergencyName: m.emergencyName || '',
          emergencyPhone: m.emergencyPhone || '', notes: m.notes || '',
        });
      }).catch((e) => setError(e.message));
    }
  }, [id]);

  const onPhoto = async (file) => {
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image(); i.onload = () => res(i); i.onerror = rej;
        i.src = URL.createObjectURL(file);
      });
      const max = 512;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      setPhotoFile(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
    } catch {
      setPhotoFile(file);
    }
    return false; // prevent antd auto upload
  };

  const submit = async (values) => {
    setError('');
    setBusy(true);
    try {
      let memberId = id;
      if (editing) {
        await api.put(`/members/${id}`, values);
      } else {
        const r = await api.post('/members', values);
        memberId = r.data.member._id;
      }
      if (photoFile) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await api.post(`/members/${memberId}/photo`, fd);
      }
      navigate(`/members/${memberId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 680 }}>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>Back</Button>
        <Title level={3} style={{ margin: 0 }}>{editing ? 'Edit member' : 'Register member'}</Title>
      </Space>

      <ErrorBox error={error} />

      <Card>
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item label="Full name" name="fullName" rules={[{ required: true, message: 'Required' }]}>
            <Input placeholder="Amharic or Latin letters" />
          </Form.Item>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Phone number" name="phone" rules={[{ required: true, message: 'Required' }]}>
                <Input placeholder="09… or +2519…" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="ID number" name="idNumber" rules={[{ required: true, message: 'Required' }]}>
                <Input placeholder="As on the paper form" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Date of birth (optional)" name="dateOfBirth">
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Gender (optional)" name="gender">
                <Select allowClear placeholder="Select…">
                  <Select.Option value="male">Male</Select.Option>
                  <Select.Option value="female">Female</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item label="Emergency contact name" name="emergencyName">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item label="Emergency contact phone" name="emergencyPhone">
                <Input placeholder="09…" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="Notes (medical conditions, etc.)" name="notes">
            <TextArea rows={3} />
          </Form.Item>

          <Form.Item label="Photo (auto-resized to 512px JPEG)">
            <Upload beforeUpload={onPhoto} showUploadList={photoFile ? [{ name: 'photo.jpg' }] : false} maxCount={1} accept="image/*">
              <Button icon={<UploadOutlined />}>Choose photo</Button>
            </Upload>
            {photoFile && <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>Photo selected — will upload on save</Text>}
          </Form.Item>

          <Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" loading={busy}>
                {editing ? 'Save changes' : 'Register member'}
              </Button>
              <Button onClick={() => navigate(-1)}>Cancel</Button>
            </Space>
          </Form.Item>

          {!editing && (
            <Text type="secondary">Member code (e.g. G1-000123) is generated automatically. Join date is today.</Text>
          )}
        </Form>
      </Card>
    </div>
  );
}
