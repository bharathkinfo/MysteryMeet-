import api from './api';

export async function listProofs({ status = 'pending', eventCode } = {}) {
  const { data } = await api.get('/admin/proofs', {
    params: { status, ...(eventCode ? { eventCode } : {}) },
  });
  return data;
}

export async function reviewProof(proofId, payload) {
  const { data } = await api.patch(`/admin/proofs/${proofId}`, payload);
  return data;
}

export async function updateEvent(code, payload) {
  const { data } = await api.patch(`/admin/events/${code}`, payload);
  return data;
}

export async function importChallenges(challenges) {
  const { data } = await api.post('/admin/challenges/import', { challenges });
  return data;
}
