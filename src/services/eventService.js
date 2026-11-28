import api from './api';

export async function joinEvent(code) {
  const { data } = await api.post(`/events/${code}/join`);
  return data;
}

export async function getEvent(code) {
  const { data } = await api.get(`/events/${code}`);
  return data;
}

export async function getAttendees(code) {
  const { data } = await api.get(`/events/${code}/attendees`);
  return data;
}

export async function getDashboard(code) {
  const { data } = await api.get(`/events/${code}/dashboard`);
  return data;
}
