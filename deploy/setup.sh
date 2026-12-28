#!/bin/bash
# DinoJam 서버 설치 (Ubuntu 24.04). 게임 서버, PostgreSQL, HTTPS를 한 컴퓨터에 설치합니다.
# 네이버 클라우드에서는 Init Script에 deploy/ncloud-init.sh를 넣으면 서버가 처음 켜질 때 실행됩니다.
# 여러 번 실행해도 DB와 비밀키는 그대로 남습니다.
set -euo pipefail

REPO=https://github.com/SpongeBaeb/Dino-Game-2P.git
BRANCH=${BRANCH:-master}
DOMAIN=${DOMAIN:-}            # 비워 두면 <공인 IP>.sslip.io 주소를 씁니다

APP=/opt/dinojam
ENV_FILE=/etc/dinojam.env
export DEBIAN_FRONTEND=noninteractive

# 메모리가 1GB인 서버에서 설치 중에 멈추지 않게 합니다
if [ ! -f /swapfile ] && [ -z "$(swapon --show --noheadings)" ]; then
    fallocate -l 1G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y git curl openssl iptables postgresql nodejs npm caddy

# 서버 안의 방화벽이 80과 443번 포트를 막는 이미지도 있습니다. 네이버 클라우드의 ACG에서도 두 포트를 열어야 합니다
for port in 80 443; do
    iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null ||
        iptables -I INPUT -p tcp --dport "$port" -j ACCEPT
done
if [ -d /etc/iptables ]; then iptables-save > /etc/iptables/rules.v4; fi

id dinojam &>/dev/null || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin dinojam

# DB는 이 컴퓨터의 dinojam 사용자만 접속할 수 있어서 비밀번호가 없습니다 (peer 인증)
systemctl enable --now postgresql
as_postgres() { runuser -u postgres -- "$@"; }
[ "$(as_postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname = 'dinojam'")" = 1 ] || as_postgres createuser dinojam
[ "$(as_postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'dinojam'")" = 1 ] || as_postgres createdb -O dinojam dinojam

if [ -z "$DOMAIN" ]; then
    DOMAIN="$(curl -fsS --retry 5 https://checkip.amazonaws.com | tr . -).sslip.io"
fi

# 저장소의 server/.env는 공개되어 있으므로, 여기 적은 값이 그 값을 대신합니다
JWT_SECRET=$(sed -n 's/^JWT_SECRET=//p' "$ENV_FILE" 2>/dev/null || true)
umask 077
cat > "$ENV_FILE" <<ENV
NODE_ENV=production
PORT=3000
DB_HOST=/var/run/postgresql
DB_PORT=5432
DB_NAME=dinojam
DB_USER=dinojam
JWT_SECRET=${JWT_SECRET:-$(openssl rand -hex 48)}
JWT_EXPIRES_IN=7d
FRONTEND_URL=https://$DOMAIN
ADMIN_SOCKET=/run/dinojam/admin.sock
ENV
umask 022

cat > /etc/systemd/system/dinojam.service <<UNIT
[Unit]
Description=DinoJam game server
After=network.target postgresql.service
Wants=postgresql.service

[Service]
User=dinojam
WorkingDirectory=$APP/server
EnvironmentFile=$ENV_FILE
RuntimeDirectory=dinojam
RuntimeDirectoryMode=0700
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT

cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
    encode gzip
    @private path /.* /server/* /deploy/*
    respond @private 404
    reverse_proxy localhost:3000
}
CADDY

# 새 코드를 올린 뒤에는 서버에서 "sudo dinojam-update"만 실행하면 됩니다
cat > /usr/local/bin/dinojam-update <<UPDATE
#!/bin/bash
set -euo pipefail
[ -d $APP/.git ] || git clone --no-checkout $REPO $APP
git -C $APP fetch origin "\${1:-$BRANCH}"
git -C $APP checkout --force --detach FETCH_HEAD
npm --prefix $APP/server ci --omit=dev
systemctl restart dinojam
UPDATE
chmod 755 /usr/local/bin/dinojam-update

# 닉네임, 차단, 비밀번호, 접속 인원과 오류를 다루는 관리 도구: "sudo dinojam-admin"
ln -sf $APP/deploy/dinojam-admin /usr/local/bin/dinojam-admin

systemctl daemon-reload
systemctl enable dinojam caddy
/usr/local/bin/dinojam-update "$BRANCH"
systemctl restart caddy

echo "설치 완료: https://$DOMAIN"
