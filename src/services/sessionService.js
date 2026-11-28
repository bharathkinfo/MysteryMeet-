import api from './api';

export async function createSession(payload) {
  const { data } = await api.post('/sessions', payload);
  return data;
}

export async function getActiveSession() {
  const { data } = await api.get('/sessions/active');
  return data;
}

export async function acceptSession(sessionId) {
  const { data } = await api.post(`/sessions/${sessionId}/accept`);
  return data;
}

export async function declineSession(sessionId) {
  await api.post(`/sessions/${sessionId}/decline`);
}

export async function cancelSession(sessionId) {
  const { data } = await api.post(`/sessions/${sessionId}/cancel`);
  return data;
}

export async function submitHandshake(sessionId, code) {
  const { data } = await api.post(`/sessions/${sessionId}/handshake`, { code });
  return data;
}

export async function requestHint(sessionId) {
  const { data } = await api.post(`/sessions/${sessionId}/hint`);
  return data;
}

export async function submitAnswer(sessionId, answer) {
  const { data } = await api.post(`/sessions/${sessionId}/submit`, { answer });
  return data;
}
