import api from './api';

export async function getMe() {
  const { data } = await api.get('/me');
  return data;
}

export async function updateMe(payload) {
  const { data } = await api.put('/me', payload);
  return data;
}

export async function getMeta() {
  const { data } = await api.get('/meta');
  return data;
}

export async function getAchievements(eventCode) {
  const { data } = await api.get('/me/achievements', {
    params: eventCode ? { eventCode } : undefined,
  });
  return data;
}

export async function getHistory({ status = 'all', eventCode } = {}) {
  const { data } = await api.get('/me/history', {
    params: { status, ...(eventCode ? { eventCode } : {}) },
  });
  return data;
}
