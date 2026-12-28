/**
 * systemd로 실행 중이면 console.error의 각 줄 앞에 <3>(오류 등급)을 붙입니다.
 * 그래야 journalctl -p err 로 보통 기록과 오류를 나눠 볼 수 있습니다.
 */
const { format } = require('util');

function markErrors() {
    if (!process.env.JOURNAL_STREAM) return;
    console.error = (...args) => {
        process.stderr.write(format(...args).split('\n').map(line => `<3>${line}\n`).join(''));
    };
    process.on('uncaughtExceptionMonitor', error => console.error('서버가 오류로 멈췄습니다:', error));
}

module.exports = { markErrors };
