# Chanyuxi 博客生产部署手册

适用范围为两个独立的 GitHub 仓库、一台 Debian amd64 服务器及一个 Vercel 项目。本文默认 SSH 使用 22 端口，部署路径为 `/opt/blog`。命令中的 `YOUR_...` 代表需要替换的值。服务器示例在管理员的 Bash 中执行，工作站示例使用 PowerShell。

| 访问入口 | 部署位置 | API 地址 |
| --- | --- | --- |
| `https://110.40.228.75` | Debian 上的 Caddy → Nginx | `https://110.40.228.75`（同源 `/api`） |

当前处于域名备案阶段，站点与 API 临时共用 IP 入口，由 Caddy 按路径分流：`/api/*` 转发到 NestJS，其余请求转发到前端 Nginx。备案通过后恢复下文的多域名配置（`.space` 由 Vercel 提供，`.top` 由 Debian 提供，各配一个 API 子域）。共享 PostgreSQL、Redis、账号及内容。一个 API 实例升级时可能有短暂停顿，Debian 不可用时动态功能都会受影响。

## 操作顺序

1. 准备两个 Docker Hub 仓库、两个 GitHub 生产环境和域名。先关着 SSH 自动部署。
2. 解决前端契约包依赖，分别让两个仓库的 `prod` 构建出首版镜像，抄下两个摘要。
3. 备份原有服务和数据，安装 Debian 部署文件，手工启动并验证两站共用的 API 和 `.top`。
4. 在 Vercel 切换 `.space`，验证两站登录。最后启用两个仓库的 SSH 自动部署。

> 现有生产站迁移前，先记录 Vercel 当前生产版本、域名和环境，保留旧镜像、Compose 文件和数据库备份。先在新环境验证数据和应用。不要在仍指向旧生产环境的 Vercel 项目中提前删除发布过滤规则并推送其生产分支。可先关闭旧项目的自动构建或在独立项目验收后再切换域名。

## 1. Docker Hub

1. 登录 [Docker Hub](https://hub.docker.com/)，选择 **My Hub → Repositories → Create repository**。选择 Namespace，Repository Name 填 `blog-api`，选好可见性后创建。再创建 `blog-web`。例如个人 Docker ID 为 `chanyuxi` 时，完整名称是 `docker.io/chanyuxi/blog-api` 和 `docker.io/chanyuxi/blog-web`。Namespace 只填账号或组织名，不加协议、仓库名或斜杠。参见[创建仓库](https://docs.docker.com/docker-hub/repos/create/)。
2. 选择可见性。[Personal 计划](https://docs.docker.com/docker-hub/usage)最多一个私有仓库。若接受公开站点构建产物，可将 `blog-web` 设为公开，`blog-api` 设为私有。前端只装入编译后的 `dist/` 和 Nginx 配置。任何 `VITE_*` 值都会随前端公开。
3. 登录 [Docker Home](https://app.docker.com/)，点击头像 → **Account settings → Personal access tokens → Generate new token**。描述填 `github-blog-push`，设置有效期，选 **Repo Read & Write**，点击 Generate，立即复制并保存。两个 GitHub 仓库可以共用这个令牌，也可以分开生成以便分别撤销。个人写令牌可向账号有权管理的仓库推送镜像。等配置 Debian 时另建 `debian-blog-pull`，选 **Repo Read-only**，能拉取私有镜像。参见[令牌生成](https://docs.docker.com/security/access-tokens/personal-access-tokens/)和[权限说明](https://docs.docker.com/security/access-tokens/reference/)。
4. 保留历史 `sha-<完整提交 SHA>` 标签及对应镜像，保证回退时还能拉取。服务器使用 `sha256:` 开头的完整镜像摘要。两个值不同，不能把 Git SHA 填进 `release.env`。

## 2. GitHub

### 分支与工作流

| 仓库 | 日常检查 | 正式发布 |
| --- | --- | --- |
| `chanyuxi.github.io` | `.github/workflows/ci.yml` 在 PR 和 `master` 执行 lint、类型检查和构建 | `.github/workflows/vite-build-and-deploy.yaml` 在 `prod` 构建 `blog-web` |
| `blog-api` | `.github/workflows/ci.yml` 在 PR 和 `main` 执行 `pnpm check` | `.github/workflows/docker.yml` 在 `prod` 构建 `blog-api` |

1. 先将本次改动审查合入各自的日常分支。前端还需合入正在进行的 API 拆分。务必让旧 `master`、`main` 也拿到更新后的工作流，否则旧分支的旧 YAML 仍可能部署 Pages 或推送 GHCR。确认没有其他部署任务后，按需撤下旧 GitHub Pages 站点。
2. **契约包前置条件**。在前端确保 `@chanyuxi/blog-contracts` 的声明与锁文件一致，干净检出时可安装，且不依赖相邻的 `../blog-api` 目录。当前工作流保留 `pnpm install --frozen-lockfile`。私有源需要为 Actions 和 Vercel 分别提供受限读取权限，当前示例按可直接安装的包配置。契约问题解决前可以先配置平台和构建后端镜像。
3. 两个仓库都打开 Settings → Actions → General，确认允许使用 GitHub、pnpm 和 Docker Actions。工作流引用 `@v4`、`@v6`、`@v7` 等主版本标签，默认工作流权限只需读取。如果组织强制要求完整提交 SHA，主版本标签会被该规则拦截。
4. 分别打开[前端 Environments](https://github.com/chanyuxi/chanyuxi.github.io/settings/environments) 和[后端 Environments](https://github.com/chanyuxi/blog-api/settings/environments)。点击 **New environment**，输入 `production`，点击 **Configure environment**。在 Deployment branches and tags 选择 **Selected branches and tags → Add deployment branch or tag rule**，类型选 Branch，填写 `prod`，保存。GitHub Free 的私有仓库不支持 Environments，详见[账号方案](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)。
5. 首次只推镜像。在两个 `production` 页面分别用 **Add environment variable** 添加两个 Docker Hub 变量，用 **Add environment secret** 添加写令牌。个人账号的两个变量通常都填 Docker ID。再到[前端仓库变量](https://github.com/chanyuxi/chanyuxi.github.io/settings/variables/actions)和[后端仓库变量](https://github.com/chanyuxi/blog-api/settings/variables/actions)点击 **New repository variable**，设置 `DEPLOY_ENABLED=false`。这个开关要放在仓库级别，留空也会跳过 SSH。其他 `DEPLOY_*` 项可在第 5 节补齐。

| 位置 | 名称 | 内容 |
| --- | --- | --- |
| Settings → Secrets and variables → Actions → Variables | `DEPLOY_ENABLED` | 初始为 `false`。全部验证通过后改为小写 `true` |
| production → Environment variables | `DOCKERHUB_USERNAME` | Docker Hub 登录账号 |
| 同上 | `DOCKERHUB_NAMESPACE` | 镜像所属个人或组织，同服务器 `.env` |
| 同上 | `DEPLOY_HOST` | 直达 SSH 服务器的域名或 IP，无协议、端口和路径 |
| 同上 | `DEPLOY_PORT` | 可选，默认 `22` |
| 同上 | `DEPLOY_USER` | 前端填 `deploy-web`，后端填 `deploy-api` |
| production → Environment secrets | `DOCKERHUB_TOKEN` | 当前仓库的 Docker Hub 写入令牌 |
| 同上 | `DEPLOY_KEY` | 对应服务独立的 OpenSSH 私钥全文，包括首尾行，第 5 节生成 |
| 同上 | `DEPLOY_KNOWN_HOSTS` | 已核验的服务器主机公钥记录，第 5 节生成 |

6. 在 Code → Branches 从准备好的提交创建 `prod`，或将发布 PR 合并到已有 `prod`。日常开发分支不必改名。Settings → Rules → Rulesets 给 `prod` 禁止强推和删除，要求通过 PR 和名为 `check` 的检查。注意创建 `prod` 也可能触发首次构建。此时不要把 Vercel 生产分支切到还不能提供服务的新版本。
7. 分别打开 Actions → Publish blog-api / Publish blog-web。首次 `image` 通过且 `deploy` 跳过是预期行为。在 Summary 复制两个 `sha256:` 加 64 位小写十六进制字符的摘要，确认 Docker Hub 的提交标签存在。若镜像不是 `linux/amd64`，先核对实际主机架构。当前使用 `ubuntu-latest` 原生架构，ARM 服务器需要调整构建平台。

## 3. DNS 和 Debian 准备

当前入口直接使用 Debian 公网 IPv4（`110.40.228.75`），无需等待域名解析。备案通过后再补充 `chanyuxi.top`、`api.chanyuxi.top`、`api.chanyuxi.space` 的 A 记录指向 Debian 公网 IPv4；仅在 IPv6 已可用时配置 AAAA。`chanyuxi.space` 按 Vercel 项目的 Domains 页面配置，保留两个明确的 API 子域记录。检查云安全组和服务器防火墙，开放 TCP 80、443 和所用 SSH 端口，HTTP/3 还可开放 UDP 443。不要公开 3000、8080、5432 或 6379。SSH 必须能从 Actions runner 访问，不能把 Web CDN 域名当 SSH 入口。

检查 `uname -m`、`docker version`、`docker compose version` 和 `ss -lntup`。已有容器、数据库或反向代理时先核对端口、卷名和网络。下面命令仅用于全新 Debian，已有 Docker 请先看 [Docker 官方安装说明](https://docs.docker.com/engine/install/debian/) 的冲突包与版本要求。

```bash
sudo -i
apt-get update
apt-get install -y ca-certificates curl sudo openssh-server util-linux openssl
install -d -m 0755 /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat >/etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: main
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker
docker compose version
```

服务器脚本通过 sudo 以 root 运行，所以在 root 环境执行 `docker login --username YOUR_DOCKERHUB_USERNAME`，在 Password 提示输入**只读**令牌。不要将该令牌写入应用的 `.env`。有条件时配置 Docker 凭证助手。

### 旧数据检查

- 现有 Compose 项目名为 `blog-api`，默认 PostgreSQL 卷为 `blog-api_postgres_data`。检查旧服务器的 `docker compose ls`、`docker volume ls` 和容器挂载。如果旧项目用了 `-p` 或自定义卷，请先对齐。不可把旧大版本的 PostgreSQL 数据目录直接挂给 PostgreSQL 18。
- 在原部署目录使用原版本配置备份。以下命令适用于已使用本项目 PostgreSQL 服务的旧部署。在升级前将备份复制到受控的异机存储，并用隔离数据库试恢复。备份还应包含配置、上传对象和必要的 Caddy 数据。

```bash
umask 077
backup="/root/blog-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T postgres sh -ec 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup"
docker compose exec -T postgres pg_restore -l < "$backup" >/dev/null
```

- `pg_restore -l` 只检查目录可读。旧原型数据库、前端原有 API 表和用户身份可能与本服务的 `auth`、`app` 表不同，需先演练数据转换。Drizzle 不会自动导入原系统内容。严禁在保留数据的环境运行 `docker compose down -v`。

## 4. 复制配置与首次安装

交付文件来自后端仓库。生产机不需要克隆源码，也不需要安装 Node.js。先用管理员账号通过可信通道核对 SSH 主机指纹。下面假定管理员家目录可写，`blog-bootstrap` 是新建的临时上传目录。已有文件时先选新的目录名。

在本地 PowerShell 中进入 `blog-api`，上传非敏感模板和脚本。

```powershell
$server = 'YOUR_ADMIN@YOUR_SSH_HOST'
$port = 22
ssh -p $port $server 'mkdir -m 700 ~/blog-bootstrap'
scp -P $port docker-compose.yml deploy/Caddyfile deploy/blog-deploy deploy/.env.example deploy/release.env.example "${server}:blog-bootstrap/"
```

在 Debian 管理员的 Bash 执行。下面引用的 `$HOME` 是上传文件的账号的家目录。先备份任何旧部署配置。`install` 会覆盖同名配置和脚本，`.env` 和 `release.env` 只在缺失时初始化。

```bash
cd "$HOME/blog-bootstrap"
sudo install -d -m 0700 /opt/blog /opt/blog/deploy
sudo install -m 0644 docker-compose.yml /opt/blog/docker-compose.yml
sudo install -m 0644 Caddyfile /opt/blog/deploy/Caddyfile
sudo install -m 0755 blog-deploy /usr/local/sbin/blog-deploy
sudo test -f /opt/blog/.env || sudo install -m 0600 .env.example /opt/blog/.env
sudo test -f /opt/blog/release.env || sudo install -m 0600 release.env.example /opt/blog/release.env
sudoedit /opt/blog/.env /opt/blog/release.env
```

按 [deploy/.env.example](../deploy/.env.example) 核对 `/opt/blog/.env`。这是 Compose 的生产配置，和根目录供本地开发用的 `.env.example` 分开。

| 配置 | 要求 |
| --- | --- |
| `DOCKERHUB_NAMESPACE` | 与 GitHub 中两个仓库的变量完全一致 |
| `POSTGRES_USER`、`POSTGRES_PASSWORD`、`POSTGRES_DB` | 已有数据卷必须沿用现有凭据。新数据库建议用户名和库名用字母数字下划线，密码用 `openssl rand -hex 32`，避免 URL 保留字符 |
| `AUTH_SECRET` | 原系统已经使用 Better Auth 时保留原密钥。新安装另运行一次 `openssl rand -hex 32`，不要复用数据库密码 |
| `BETTER_AUTH_URL` | 当前填 `https://110.40.228.75`（不加 `/api` 或末尾斜杠）。备案后改回 `https://api.chanyuxi.space`，再按需设置 `BETTER_AUTH_SECONDARY_URL=https://api.chanyuxi.top` |
| `CORS_ORIGINS` | 当前填 `https://110.40.228.75`。备案后为 `https://chanyuxi.space,https://chanyuxi.top`。不加入通配预览域名 |
| `TRUST_PROXY` | 默认 `172.20.0.0/24`。若和现有网络冲突，调整 Compose 的 edge 子网并同步此值，backend 默认 `172.20.1.0/24` |
| `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_USER`、`SMTP_PASSWORD`、`SMTP_FROM` | 全部按发信服务填写。常见 STARTTLS 587 对应 `false`，隐式 TLS 465 对应 `true`。发件地址须通过供应商验证 |
| `STORAGE_*`、`AI_*` | 未使用时保持注释。启用时完整填写存储四项或 AI 的 URL 与密钥 |

Compose 注入运行环境、监听地址、数据库 URL 和 Redis URL。不要把 Docker Hub、SSH 凭据或 `WEB_DIGEST`、`API_DIGEST` 放进应用 `.env`。从旧方案迁移时移除过时的 `API_DOMAIN`、`BLOG_API_IMAGE` 和 `IMAGE_TAG`。包含 `$` 等特殊字符的 SMTP 密码可用 Compose 单引号字面值。

`/opt/blog/release.env` 必须填写前后端**两个真实摘要**，不要填镜像名称、引号、空格或 Windows 回车。用管理员账号保存。服务器脚本会重写这个文件，只保留下面两项。

```dotenv
WEB_DIGEST=sha256:YOUR_64_LOWERCASE_HEX_DIGITS_FOR_WEB
API_DIGEST=sha256:YOUR_64_LOWERCASE_HEX_DIGITS_FOR_API
```

确认 DNS 已生效、已有数据已备份、镜像架构匹配。进入 root Bash，使用相同的两个 env 文件。`config --quiet` 校验时不打印展开后的密钥。

```bash
sudo -i
cd /opt/blog
set -euo pipefail
chmod 600 .env release.env
unset WEB_DIGEST API_DIGEST
dc=(docker compose --env-file .env --env-file release.env -f docker-compose.yml)
"${dc[@]}" --profile migrate config --quiet
"${dc[@]}" --profile migrate pull
"${dc[@]}" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
"${dc[@]}" run --rm --no-deps web nginx -t
"${dc[@]}" up -d --wait postgres redis
"${dc[@]}" --profile migrate run --rm --no-deps -T migrate
"${dc[@]}" up -d --wait --wait-timeout 150 api web caddy
"${dc[@]}" ps
```

迁移失败时停在此处，检查数据库账号、旧表和迁移日志。已有 Caddy 可能继续使用旧挂载文件。如果改了 Caddyfile，校验后执行 `"${dc[@]}" up -d --no-deps --force-recreate caddy` 使新配置生效，期间入口可能短暂中断。使用 `"${dc[@]}" logs --tail 100 caddy api web` 查看运行情况。

## 5. SSH 限权配置

以下步骤给两个仓库分别创建一把部署钥匙，部署账号无交互式管理员权限。不要复用个人私钥，不要把用户加入 [docker 组](https://docs.docker.com/engine/install/linux-postinstall/)。保护工作流和镜像推送权限，能发布 API 代码的身份也可能通过运行中的应用接触生产数据。

### 在可信工作站创建两对密钥

在本地 PowerShell 执行。选择未使用的文件名，专用于无人值守部署，提示输入口令时留空。妥善保管密钥文件，不要放进仓库。

```powershell
ssh-keygen -t ed25519 -f "$HOME/.ssh/blog-web-prod" -C github-blog-web
ssh-keygen -t ed25519 -f "$HOME/.ssh/blog-api-prod" -C github-blog-api
scp -P $port "$HOME/.ssh/blog-web-prod.pub" "$HOME/.ssh/blog-api-prod.pub" "${server}:blog-bootstrap/"
```

把 `blog-web-prod` 和 `blog-api-prod` 的完整私钥分别放进对应仓库 `production` 环境的 `DEPLOY_KEY`，切勿混用。上传给 Debian 的只有 `.pub` 文件。

### 在 Debian 上固定命令

从上传文件的管理员账号运行。以下命令针对新账号，每个账号只追加对应的一把公钥。若复用已有账号，请先检查是否还有其他密钥、密码或 sudo 权限。部署脚本依赖 SSH 执行固定命令，因此需要可用的 shell。

```bash
cd "$HOME/blog-bootstrap"
for service in web api; do
  account="deploy-$service"
  sudo adduser --disabled-password --gecos '' "$account"
  sudo install -d -m 0700 -o "$account" -g "$account" "/home/$account/.ssh"
  printf 'restrict,command="/usr/bin/sudo -n /usr/local/sbin/blog-deploy %s" %s\n' \
    "$service" "$(tr -d '\r\n' < "blog-$service-prod.pub")" \
    | sudo tee -a "/home/$account/.ssh/authorized_keys" >/dev/null
  sudo chown "$account:$account" "/home/$account/.ssh/authorized_keys"
  sudo chmod 0600 "/home/$account/.ssh/authorized_keys"
done
sudo visudo -f /etc/sudoers.d/blog-deploy
```

在编辑器里写入下面两行，保存后执行 `sudo visudo -c`。参数必须与脚本一致。不要授予通配参数或 `--restore` 权限。

```text
deploy-web ALL=(root) NOPASSWD: /usr/local/sbin/blog-deploy web
deploy-api ALL=(root) NOPASSWD: /usr/local/sbin/blog-deploy api
```

[OpenSSH 的 restrict 和 command](https://man.openbsd.org/sshd.8) 限制密钥只能触发指定服务。脚本从标准输入读取一行合法 digest，服务器本地决定镜像仓库。`/opt/blog`、`/usr/local/sbin/blog-deploy` 及其父目录必须由 root 控制，两个部署用户均不可写。

### 固定服务器主机密钥

在可信服务器控制台执行以下命令，核对指纹并读取**公开**主机密钥。

```bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
sudo cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
```

两个仓库的 `DEPLOY_KNOWN_HOSTS` 都使用同一台主机的记录。把控制台输出的密钥类型和完整 Base64 公钥接在 `DEPLOY_HOST` 后。默认端口示例为 `ssh.example.com ssh-ed25519 AAAA...`，自定义端口示例为 `[ssh.example.com]:2222 ssh-ed25519 AAAA...`。用 IP 连接时主机部分也填 IP。不要只粘贴 SHA256 指纹，也不要关闭主机身份校验。

在可信工作站把已核实的那一行保存到 `$HOME/.ssh/blog-known-hosts`。先发送无效摘要，预期看到 `Invalid digest` 和退出码 64，不会替换容器。若失败于登录，先检查公钥、账号权限、端口、主机密钥与 `sudo visudo -c`。

```powershell
$sshHost = 'YOUR_SSH_HOST'
foreach ($service in 'web','api') {
  'invalid' | ssh -T -p $port -i "$HOME/.ssh/blog-$service-prod" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$HOME/.ssh/blog-known-hosts" "deploy-$service@$sshHost" deploy
  if ($LASTEXITCODE -ne 64) { throw "Check SSH for $service" }
}
```

## 6. Vercel

1. 打开前端项目，确认 Git 连接的是 `chanyuxi.github.io`，Root Directory 为仓库根目录。设置 Framework Preset 为 Vite，Node.js 为 24.x，Build Command 为 `pnpm run build`，Output Directory 为 `dist`。
2. 在 Settings → Environment Variables 的 Production 范围设置下表。不要把 API 服务密钥放进 Vercel 的客户端变量。确认服务器和数据已准备好后再切生产域名。

| 名称 | 值 |
| --- | --- |
| `VITE_API_BASE_URL` | `https://api.chanyuxi.space`，不带 `/api`，客户端已有这个路径 |
| `VITE_ENABLE_VERCEL_ANALYTICS` | `true`，启用 Vercel Analytics 和 Speed Insights。如未使用可保持 `false` |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`，让构建使用 `package.json` 的 `packageManager` 版本 |
| `HUSKY` | `0` |

3. 安装命令使用 `pnpm install --frozen-lockfile`。在首次构建日志中核对当前的 pnpm 12.6.0 和 Node 24.x。若构建平台识别到了旧 pnpm，检查 [Vercel 的包管理器说明](https://vercel.com/docs/package-managers) 及 Corepack 环境变量。`VITE_*` 在 [Vite 构建期写入](https://vite.dev/guide/env-and-mode)，更改后需要重新构建。
4. 进入 Settings → Build and Deployment → Ignored Build Step，清除旧的 release 提交过滤命令，恢复自动判断。仓库 `vercel.json` 已保留 SPA 重写并使用 [Git 部署白名单](https://vercel.com/docs/project-configuration/git-configuration) 只允许 `prod` 自动构建。旧分支若仍保留旧版 `vercel.json` 可能沿用旧行为，需同步配置。
5. 到 [Settings → Environments → Production → Branch Tracking](https://vercel.com/docs/git) 选择 `prod`，在 Domains 将 `chanyuxi.space` 指向 Production。通过 `prod` 的新提交或控制台选择该分支的指定提交创建一次正式部署，核对 Git SHA 与环境。旧版部署的 Redeploy 可能仍使用旧提交。
6. Vercel 直接监听 Git，与 Docker 工作流并行。`DEPLOY_ENABLED` 只控制服务器 SSH。用 PR 检查保护 `prod`。需要 API 新字段时，先发兼容旧前端的 API，再发前端。两个站点的发布、失败和回退互相独立。

## 7. 验收与开启自动化

在外部网络检查证书、API 和站点的深链接。以下命令在 Bash 运行。

```bash
curl -fsS "https://110.40.228.75/introduction" -o /dev/null
curl -fsS "https://110.40.228.75/api/health/ready"
```

- 站点访问及直接刷新深链接均成功，浏览器网络面板请求 `https://110.40.228.75/api/...`。同源请求不依赖 CORS；备案后恢复双域名时，再验证各自的 `Access-Control-Allow-Origin` 和 `Access-Control-Allow-Credentials: true`。
- 用测试账号分别验证注册、邮件验证、登录后刷新、个人资料和退出。验证邮件和密码重置链接应使用发起请求的 API 主机。检查聊天流式首包、图片上传等已启用的功能。`/api/health/ready` 只检查数据库和 Redis。
- 将前端仓库变量 `DEPLOY_ENABLED` 改为 `true`，通过一个正常的 `prod` 更新验证 `deploy`、公网检查和 `/opt/blog/release.env` 中的 `WEB_DIGEST`。确认后同样开启后端。只改变量不会重跑已跳过的任务。若要复用首版提交，在 Actions 中重跑当前 `prod` HEAD 的完整工作流。
- SSH 作业会在部署前检查提交仍是当前 `prod` HEAD。两个仓库各自排队，服务器再用 `flock` 互斥。前端只更新 `web`。后端先用候选镜像运行一次迁移，再更新 `api`。两者都不会在日常发布时更新 PostgreSQL、Redis 或 Caddy。
- 正常发布只替换应用镜像。若更新 `docker-compose.yml`、`deploy/Caddyfile`、`deploy/blog-deploy` 或部署模板，需要按第 4 节重新同步并审核服务器配置。重新部署 Caddy 时保留证书卷。不要把真实 `.env` 或版本记录覆盖成示例。

## 8. 故障与回退

出现异常时，先把对应仓库的 `DEPLOY_ENABLED` 改为 `false` 并确认在途 SSH 任务已结束。Vercel 单独处置。先检查服务器当前状态，下面命令在 root Bash 执行。

```bash
cd /opt/blog
dc=(docker compose --env-file .env --env-file release.env -f docker-compose.yml)
"${dc[@]}" ps
"${dc[@]}" logs --tail 100 api web caddy
cat release.env
test ! -f release.previous.env || cat release.previous.env
```

| 现象 | 建议操作 |
| --- | --- |
| 前端安装报 `ERR_PNPM_OUTDATED_LOCKFILE` 或 404 | 确认契约包可读、锁文件没有本地链接、镜像和 Vercel 使用同一个版本 |
| Docker Hub 拒绝拉取或推送 | 核对 namespace、镜像可见性、令牌权限、有效期，确认 root 用户已登录 |
| SSH 连接或密钥失败 | 核对 SSH 入口和端口、主机公钥、账号对应的公钥、sudo 路径和服务器防火墙 |
| 迁移失败 | 脚本会在替换 API 前停止。先确认数据库和迁移状态，修复后重新发布 |
| 容器健康检查失败 | `release.env` 仍指向上次健康的版本，实际运行容器可能已经改变。按下方手工恢复 |
| 公网检查失败 | 容器可能已健康并写入新摘要。检查 DNS、Caddy、TLS 和旧版本记录 |
| Vercel 构建或页面异常 | 在 Deployments 选择上个可用生产部署，执行回滚。单独处理 `.top` 的镜像版本 |

### 手工回退应用镜像

`release.previous.env` 只保留上一次发生变化前的一对摘要。连续发布不同服务后，更早的值需要从 GitHub Actions 运行摘要或 Docker Hub 查找。检查版本与当前数据结构的兼容性。选择目标服务和已知健康的 digest，使用管理员模式恢复。

```bash
cd /opt/blog
service=web
digest='sha256:YOUR_KNOWN_GOOD_DIGEST'
printf '%s\n' "$digest" | /usr/local/sbin/blog-deploy "$service" --restore
```

恢复 API 时把 `service` 设为 `api`。`--restore` 跳过迁移，不会降级数据库。若新结构不兼容旧 API，先制定受控的数据恢复或修复计划，再恢复流量。正常 SSH 密钥无法传递这个选项。回退后重复第 7 节验收，修正 `prod` 的代码，再重新启用自动部署。

参考 [Compose 环境文件优先级](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)、[Compose 等待健康状态](https://docs.docker.com/reference/cli/docker/compose/up/)、[按摘要获取镜像](https://docs.docker.com/reference/cli/docker/image/pull/)、[Better Auth 多域名选项](https://better-auth.com/docs/reference/options) 和 [Cookie 跨站限制](https://better-auth.com/docs/concepts/cookies)。
