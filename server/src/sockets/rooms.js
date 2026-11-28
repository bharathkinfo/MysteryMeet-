export const userRoom = (userId) => `user:${String(userId)}`;
export const eventRoom = (eventCode) => `event:${String(eventCode).trim().toUpperCase()}`;
