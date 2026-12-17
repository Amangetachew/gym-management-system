import React, { useState, useEffect } from 'react';
import { Modal, Form, Input, Select, Button, Upload, Space, Row, Col, Typography } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import api from '../api.js';
import { ErrorBox } from './ui.jsx';

const { Text } = Typography;
const { TextArea } = Input;

/**
 * Reusable member register / edit modal.
 * Props:
 *   open       — boolean
 *   memberId   — string | null  (null = register mode)
 *   onClose    — () => void
 *   onDone     — (memberId: string) => void  called after save
 */
export default function MemberFormModal({ open, memberId, onClose, onDone }) {
  const editing = !!memberId;
  const [form] = Form.useForm();
  const [photoFile, setPhotoFile] = useState(null);
  const [photoName, setPhotoName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Load existing data when editing
  useEffect(() => {
    if (!open) return;
    setError('');
    setPhotoFile(null);
    setPhotoName('');
    form.resetFields();
    if (editing) {
      api.get(`/members/${memberId}`).then((r) => {
        const m = r.data.member;
        form.setFieldsValue({
          fullName: m.fullName,
          phone: m.phone,
          idNumber: m.idNumber,
          dateOfBirth: m.dateOfBirth ? m.dateOfBirth.slice(0, 10) : '',
          gender: m.gender || '',
          emergencyName: m.emergencyName || '',
          emergencyPhone: m.emergencyPhone || '',
          notes: m.notes || '',
        });
      }).catch((e) => setError(e.message));
    }
  }, [open, memberId]);

  const onPhoto = async (file) => {
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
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
      setPhotoName(file.name);
    } catch {
      setPhotoFile(file);
      setPhotoName(file.name);
    }
    return false; // prevent antd auto-upload
  };

  const submit = async (values) => {
    setError('');
    setBusy(true);
    try {
      let id = memberId;
      if (editing) {
        await api.put(`/members/${memberId}`, values);
      } else {
        const r = await api.post('/members', values);
        id = r.data.member._id;
      }
      if (photoFile) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await api.post(`/members/${id}/photo`, fd);
      }
      onDone(id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={editing ? 'Edit member' : 'Register new member'}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
      width={640}
      styles={{ body: { maxHeight: '75vh', overflowY: 'auto', paddingRight: 4 } }}
    >
      <ErrorBox error={error} />
      <Form form={form} layout="vertical" onFinish={submit}>
        <Form.Item label="Full name" name="fullName" rules={[{ required: true, message: 'Required' }]}>
          <Input placeholder="Amharic or Latin letters" autoFocus />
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

        <Form.Item label="Photo (auto-resized to 512 px JPEG)">
          <Upload beforeUpload={onPhoto} showUploadList={false} maxCount={1} accept="image/*">
            <Button icon={<UploadOutlined />}>Choose photo</Button>
          </Upload>
          {photoName && (
            <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
              Selected: {photoName}
            </Text>
          )}
        </Form.Item>

        <Form.Item style={{ marginBottom: 0 }}>
          <Space>
            <Button type="primary" htmlType="submit" loading={busy}>
              {editing ? 'Save changes' : 'Register member'}
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </Space>
        </Form.Item>

        {!editing && (
          <Text type="secondary" style={{ display: 'block', marginTop: 10 }}>
            Member code is generated automatically. Join date is set to today.
          </Text>
        )}
      </Form>
    </Modal>
  );
}
