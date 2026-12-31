const write = (output, level, event, details) => {
    if (process.env.LOGGING === 'off') return;
    output(JSON.stringify({ time: new Date().toISOString(), level, event, ...details }));
};

const logInfo = (event, details) => write(console.log, 'info', event, details);
const logWarning = (event, details) => write(console.warn, 'warning', event, details);
const logError = (event, details) => write(console.error, 'error', event, details);

module.exports = { logInfo, logWarning, logError };
