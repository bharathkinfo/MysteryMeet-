import api from './api';

export async function getMatches(code) {
  const { data } = await api.get(`/events/${code}/matches`);
  return data;
}

export async function refreshMatches(code) {
  const { data } = await api.post(`/events/${code}/matches/refresh`);
  return data;
}
