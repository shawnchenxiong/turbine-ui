#!/bin/bash
# ============================================================
# VoltWise 自动部署脚本
# 用法:
#   首次部署:   ./deploy.sh init
#   更新部署:   ./deploy.sh          (或 ./deploy.sh update)
#
# 首次部署会自动安装 Nginx、配置站点、申请 SSL 证书
# 更新部署只做构建 + 上传 + 重载
# ============================================================

set -euo pipefail

# ---------- 配置区 ----------
SERVER_IP="154.39.79.239"
SERVER_USER="root"
DOMAIN="water-purification.eu.cc"
REMOTE_WEB_ROOT="/var/www/${DOMAIN}"
NGINX_CONF="/etc/nginx/conf.d/${DOMAIN}.conf"
BUILD_DIR="dist"
# ---------- 配置区结束 ----------

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
error() { echo -e "${RED}[ERROR]${NC} $*"; exit 1; }

SSH_CMD="ssh -o StrictHostKeyChecking=no ${SERVER_USER}@${SERVER_IP}"

# ============================================================
# 1. 本地构建
# ============================================================
build_local() {
    info "开始构建项目..."
    npm run build
    info "构建完成 ✓"
}

# ============================================================
# 2. 上传 dist 到服务器
# ============================================================
upload_dist() {
    info "上传 dist 到服务器..."

    $SSH_CMD "mkdir -p ${REMOTE_WEB_ROOT}"

    # rsync 增量同步，删除服务器上多余文件
    rsync -avz --delete "${BUILD_DIR}/" \
        "${SERVER_USER}@${SERVER_IP}:${REMOTE_WEB_ROOT}/"

    info "上传完成 ✓"
}

# ============================================================
# 3. 配置 Nginx（仅首次部署）
# ============================================================
setup_nginx() {
    info "配置 Nginx..."

    # 检查 Nginx 是否已安装
    if ! $SSH_CMD "command -v nginx &>/dev/null"; then
        warn "Nginx 未安装，正在安装..."
        $SSH_CMD "bash -c '
            if command -v yum &>/dev/null; then
                yum install -y nginx
            elif command -v apt &>/dev/null; then
                apt update && apt install -y nginx
            else
                echo \"无法自动安装 Nginx，请手动安装\" && exit 1
            fi
        '"
    fi

    # 写入 Nginx 配置
    info "写入 Nginx 站点配置..."
    $SSH_CMD "cat > ${NGINX_CONF} << 'NGINX_EOF'
server {
    listen 80;
    server_name ${DOMAIN};

    root ${REMOTE_WEB_ROOT};
    index index.html;

    # SPA 路由 - 所有路径回退到 index.html
    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # 代理后端 API
    location /jeecg-boot/ {
        proxy_pass https://service.ccswkj.cn/jeecg-boot/;
        proxy_set_header Host service.ccswkj.cn;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_ssl_server_name on;
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 60s;

        # WebSocket 支持
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \"upgrade\";
    }

    # 代理组态设计器
    location /rcscada/ {
        proxy_pass https://service.ccswkj.cn/rcscada/;
        proxy_set_header Host service.ccswkj.cn;
        proxy_ssl_server_name on;
    }

    # 静态资源缓存
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 30d;
        add_header Cache-Control \"public, immutable\";
    }

    # gzip 压缩
    gzip on;
    gzip_types text/plain text/css application/json application/javascript
               text/xml application/xml application/xml+rss text/javascript
               image/svg+xml;
    gzip_min_length 1000;
    gzip_comp_level 6;
}
NGINX_EOF"

    # 检查并启用 Nginx
    $SSH_CMD "nginx -t && systemctl enable nginx && systemctl restart nginx"

    info "Nginx 配置完成 ✓"
}

# ============================================================
# 4. 申请 SSL 证书（仅首次部署）
# ============================================================
setup_ssl() {
    info "申请 SSL 证书..."

    if $SSH_CMD "command -v certbot &>/dev/null"; then
        warn "certbot 已安装，跳过安装"
    else
        warn "安装 certbot..."
        $SSH_CMD "bash -c '
            if command -v yum &>/dev/null; then
                yum install -y epel-release && yum install -y certbot python3-certbot-nginx
            elif command -v apt &>/dev/null; then
                apt update && apt install -y certbot python3-certbot-nginx
            fi
        '"
    fi

    # 申请证书并自动修改 Nginx 配置
    $SSH_CMD "certbot --nginx -d ${DOMAIN} --non-interactive --agree-tos --register-unsafely-without-email --redirect"

    info "SSL 证书配置完成 ✓"
}

# ============================================================
# 5. 重载 Nginx
# ============================================================
reload_nginx() {
    info "重载 Nginx..."
    $SSH_CMD "nginx -t && systemctl reload nginx"
    info "Nginx 已重载 ✓"
}

# ============================================================
# 主流程
# ============================================================
ACTION="${1:-update}"

case "$ACTION" in
    init)
        info "========== 首次部署 =========="
        build_local
        setup_nginx
        upload_dist
        reload_nginx
        setup_ssl
        info "========================================="
        info "部署完成！"
        info "  HTTP:  http://${DOMAIN}"
        info "  HTTPS: https://${DOMAIN}"
        info "========================================="
        ;;
    update)
        info "========== 更新部署 =========="
        build_local
        upload_dist
        reload_nginx
        info "========================================="
        info "更新完成！https://${DOMAIN}"
        info "========================================="
        ;;
    *)
        echo "用法: $0 {init|update}"
        echo "  init   - 首次部署（安装 Nginx + SSL）"
        echo "  update - 更新部署（构建 + 上传 + 重载）"
        exit 1
        ;;
esac
