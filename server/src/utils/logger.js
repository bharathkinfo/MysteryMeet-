const isTest = () => process.env.NODE_ENV === 'test';

function format(level, message, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...(meta !== undefined ? { meta } : {}),
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(message, meta) {
    if (!isTest() || process.env.LOG_LEVEL === 'debug') {
      console.log(format('info', message, meta));
    }
  },
  warn(message, meta) {
    if (!isTest() || process.env.LOG_LEVEL === 'debug') {
      console.warn(format('warn', message, meta));
    }
  },
  error(message, meta) {
    console.error(format('error', message, meta));
  },
  debug(message, meta) {
    if (process.env.LOG_LEVEL === 'debug') {
      console.debug(format('debug', message, meta));
    }
  },
};
