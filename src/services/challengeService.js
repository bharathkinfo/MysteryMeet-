import api from './api';

export async function listChallenges(code) {
  const { data } = await api.get(`/events/${code}/challenges`);
  return data;
}
