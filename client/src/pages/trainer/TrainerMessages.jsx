import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Avatar, Badge, Button, Input, Spin } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import api, { fmtDateTime } from '../../api.js';
import { useAuth } from '../../auth.jsx';

const { TextArea } = Input;

export default function TrainerMessages() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [threads, setThreads] = useState([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('memberId') || '');
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadThreads = async (preferMemberId) => {
    try {
      const r = await api.get('/trainer/messages/threads');
      const list = r.data.threads || [];
      setThreads(list);
      const targetId = preferMemberId || selectedId || searchParams.get('memberId');
      if (targetId && list.some((t) => String(t.member._id) === String(targetId))) {
        setSelectedId(String(targetId));
      } else if (list.length > 0 && !selectedId) {
        setSelectedId(String(list[0].member._id));
      }
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingThreads(false);
    }
  };

  const loadMessages = async (memberId) => {
    if (!memberId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    try {
      const r = await api.get('/trainer/messages', { params: { memberId } });
      setMessages(r.data.messages || []);
      // Clear local unread count for this thread right away
      setThreads((prev) =>
        prev.map((t) =>
          String(t.member._id) === String(memberId) ? { ...t, unreadCount: 0 } : t
        )
      );
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingMsgs(false);
    }
  };

  useEffect(() => {
    loadThreads(searchParams.get('memberId') || '');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const paramId = searchParams.get('memberId');
    if (paramId && paramId !== selectedId) {
      setSelectedId(paramId);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    }
  }, [selectedId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const selectMember = (id) => {
    setSelectedId(String(id));
    setSearchParams({ memberId: String(id) }, { replace: true });
  };

  const send = async () => {
    if (!body.trim() || !selectedId) return;
    setSending(true);
    setError('');
    const text = body.trim();
    try {
      await api.post('/trainer/messages', { memberId: selectedId, body: text });
      setBody('');
      await Promise.all([loadMessages(selectedId), loadThreads(selectedId)]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const selectedThread = threads.find((t) => String(t.member._id) === String(selectedId));

  if (loadingThreads) {
    return <Spin style={{ display: 'block', margin: '60px auto' }} />;
  }

  return (
    <div>
      <div className="page-date-label" style={{ marginBottom: 4 }}>Communication</div>
      <h1 className="page-main-title" style={{ marginBottom: 22 }}>MESSAGES</h1>

      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 14, borderRadius: 10 }} />}

      {threads.length === 0 ? (
        <div className="dash-card" style={{ padding: 28, color: 'var(--muted)' }}>
          No assigned members yet. Assign members in <strong>My Members</strong> to message them.
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(230px, 280px) 1fr',
          gap: 18,
          alignItems: 'stretch',
        }}>
          {/* Left: Assigned members thread list */}
          <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', maxHeight: 540 }}>
            <div className="dash-card-header" style={{ padding: '16px 18px' }}>
              <div className="dash-card-title">Members ({threads.length})</div>
            </div>
            <div style={{ overflowY: 'auto', flex: 1 }}>
              {threads.map((t) => {
                const m = t.member;
                const active = String(m._id) === String(selectedId);
                return (
                  <button
                    key={m._id}
                    type="button"
                    onClick={() => selectMember(m._id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '12px 16px',
                      border: 'none',
                      borderBottom: '1px solid var(--border)',
                      background: active ? '#faf7ec' : '#fff',
                      borderLeft: active ? '3px solid #d4ad4a' : '3px solid transparent',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {m.photoUrl ? (
                      <Avatar src={`/api/files/${m.photoUrl.split('/').pop()}`} size={36} style={{ flexShrink: 0 }} />
                    ) : (
                      <Avatar size={36} style={{ background: '#14130f', color: '#d4ad4a', fontWeight: 700, flexShrink: 0 }}>
                        {(m.fullName || '?')[0].toUpperCase()}
                      </Avatar>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {m.fullName}
                        </span>
                        {t.unreadCount > 0 && (
                          <Badge
                            count={t.unreadCount}
                            size="small"
                            style={{ backgroundColor: '#d4ad4a', color: '#14130f', fontWeight: 800, boxShadow: 'none' }}
                          />
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                        {t.lastBody || m.memberCode}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active conversation */}
          <div className="dash-card" style={{ display: 'flex', flexDirection: 'column', height: 540 }}>
            <div className="dash-card-header" style={{ padding: '14px 20px' }}>
              <div>
                <div className="dash-card-title">{selectedThread?.member.fullName || 'Select a member'}</div>
                {selectedThread && (
                  <div className="dash-card-subtitle">{selectedThread.member.memberCode}</div>
                )}
              </div>
              <Button size="small" onClick={() => selectedId && loadMessages(selectedId)}>Refresh</Button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 18, background: '#faf9f5', display: 'flex', flexDirection: 'column' }}>
              {loadingMsgs && !messages.length ? (
                <Spin style={{ margin: 'auto' }} />
              ) : messages.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--muted)', margin: 'auto', fontSize: '0.88rem' }}>
                  No messages with {selectedThread?.member.fullName} yet. Say hello!
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = String(m.senderId?._id || m.senderId) === String(user?.id);
                  return (
                    <div
                      key={m._id}
                      style={{
                        display: 'flex',
                        justifyContent: isMine ? 'flex-end' : 'flex-start',
                        marginBottom: 10,
                        alignItems: 'flex-end',
                        gap: 8,
                      }}
                    >
                      {!isMine && (
                        <Avatar size={28} style={{ background: '#14130f', color: '#d4ad4a', fontWeight: 800, fontSize: 11, flexShrink: 0 }}>
                          {(m.senderId?.name || selectedThread?.member.fullName || 'M')[0].toUpperCase()}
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
                })
              )}
              <div ref={bottomRef} />
            </div>

            <div style={{ padding: 14, borderTop: '1px solid var(--border)', background: '#fff', display: 'flex', gap: 8 }}>
              <TextArea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={handleKey}
                placeholder={`Message ${selectedThread?.member.fullName || 'member'}… (Enter to send)`}
                autoSize={{ minRows: 1, maxRows: 3 }}
                maxLength={2000}
                disabled={sending || !selectedId}
                style={{ borderRadius: 8, resize: 'none', flex: 1 }}
              />
              <Button
                type="primary"
                icon={<SendOutlined />}
                onClick={send}
                loading={sending}
                disabled={!body.trim() || !selectedId}
                style={{ height: 'auto', background: '#d4ad4a', borderColor: '#d4ad4a', color: '#14130f', fontWeight: 700, borderRadius: 8 }}
              >
                Send
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
