import React, { useEffect, useState, useRef } from 'react';
import { Input, Button, Alert, Avatar, Spin } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../api.js';
import { useAuth } from '../auth.jsx';

const { TextArea } = Input;

export default function PortalMessages() {
  const { user }                  = useAuth();
  const [messages, setMessages]   = useState([]);
  const [trainerName, setTrainer] = useState('');
  const [body, setBody]           = useState('');
  const [loading, setLoading]     = useState(false);
  const [sending, setSending]     = useState(false);
  const [error, setError]         = useState('');
  const bottomRef                 = useRef(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get('/me/messages');
      setMessages(r.data.messages || []);
      setTrainer(r.data.trainerName || '');
      await api.post('/me/messages/read').catch(() => {});
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = async () => {
    if (!body.trim()) return;
    setSending(true); setError('');
    try { await api.post('/me/messages', { body: body.trim() }); setBody(''); load(); }
    catch (e) { setError(e.message); }
    finally { setSending(false); }
  };

  const handleKey = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };

  if (loading && !messages.length) return <Spin style={{ display: 'block', margin: '40px auto' }} />;

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      {/* Page header */}
      <div className="page-date-label" style={{ marginBottom: 4 }}>Communication</div>
      <h1 className="page-main-title" style={{ marginBottom: 4 }}>MESSAGES</h1>
      {trainerName && (
        <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginBottom: 20 }}>
          Conversation with <strong style={{ color: 'var(--text)' }}>{trainerName}</strong>
        </div>
      )}

      {!trainerName && !loading && (
        <Alert type="info" message="You don't have an assigned trainer yet. Contact the gym." showIcon style={{ marginBottom: 16 }} />
      )}
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 8 }} />}

      {/* Thread */}
      <div style={{
        background: '#fff',
        border: '1px solid var(--border)',
        borderRadius: 10,
        height: 420,
        overflowY: 'auto',
        padding: '16px',
        marginBottom: 12,
        display: 'flex',
        flexDirection: 'column',
      }}>
        {messages.length === 0 && !loading && (
          <div style={{ textAlign: 'center', color: 'var(--muted)', marginTop: 40, fontSize: '0.88rem' }}>
            No messages yet. Say hello!
          </div>
        )}
        {messages.map((m) => {
          const isMine = String(m.senderId?._id || m.senderId) === String(user?.id);
          return (
            <div key={m._id} style={{ display: 'flex', justifyContent: isMine ? 'flex-end' : 'flex-start', marginBottom: 10, alignItems: 'flex-end', gap: 8 }}>
              {!isMine && (
                <Avatar size={28} style={{ background: '#1c1c16', color: '#c9a84c', fontWeight: 800, fontSize: 11, flexShrink: 0 }}>
                  {(m.senderId?.name || 'T')[0]}
                </Avatar>
              )}
              <div>
                <div className={isMine ? 'msg-mine' : 'msg-theirs'}>
                  {m.body}
                </div>
                <div style={{ fontSize: '0.65rem', color: 'var(--muted)', marginTop: 3, textAlign: isMine ? 'right' : 'left' }}>
                  {fmtDateTime(m.createdAt)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      {trainerName && (
        <div style={{ display: 'flex', gap: 8 }}>
          <TextArea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Type a message… (Enter to send)"
            autoSize={{ minRows: 1, maxRows: 4 }}
            maxLength={2000}
            disabled={sending}
            style={{ borderRadius: 8, resize: 'none', flex: 1 }}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={send}
            loading={sending}
            disabled={!body.trim()}
            style={{ height: 'auto', background: '#c9a84c', borderColor: '#c9a84c', color: '#1c1c16', fontWeight: 700, borderRadius: 8 }}
          >
            Send
          </Button>
        </div>
      )}
    </div>
  );
}
