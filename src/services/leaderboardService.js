import api from './api';

export async function getLeaderboard(code) {
  const { data } = await api.get(`/events/${code}/leaderboard`);
  return data;
}
