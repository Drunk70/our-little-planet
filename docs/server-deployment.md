# 私有部署与上线

部署目标是 Linux / Node.js 22+，项目目录 `/opt/our-little-planet`，以独立的 `planet` 用户运行。生产配置位于该目录的 `.env.local`，应仅允许服务器管理员与应用用户读取。

## 运行环境安全更新

Node.js 22+ 是兼容性下限，生产环境还应跟进该分支的安全发布。不能只看 `apt` 是否提示可升级：发行版的软件源可能仍提供较旧的 Node.js。2026-12-05 的维护目标是官方 Node.js 22.23.5；后续维护需重新核实安全版本。

若使用官方二进制，将对应 CPU 架构的发行包下载到私有维护目录，核对官方 `SHASUMS256.txt`，解压到 `/opt/nodejs/node-v版本-linux-架构`，文件由 root 管理。在独立副本验证 SQLite、图片处理、备份恢复、登录和构建后，再让 `/opt/nodejs/current` 指向该目录。

将 `deploy/our-little-planet-node-runtime.conf.example` 安装为网站服务的 `40-node-runtime.conf` drop-in，将 `deploy/our-little-planet-backup-node-runtime.conf.example` 安装为备份服务的同名 drop-in；执行 `systemctl daemon-reload` 后重启网站，并运行一次备份服务。这样网站和定时备份都使用 `/opt/nodejs/current/bin/node`。检查实际服务进程的 `/proc/PID/exe`，不要仅依据交互式终端的 `node -v`。保留旧运行时、旧构建及完整数据备份以便回滚。

内核也需要持续更新的元包。Ubuntu 虚拟机若只安装某个版本的 `linux-image-*` 而缺少 `linux-image-virtual` 等跟踪包，普通自动更新可能不会安装新内核。维护前检查软件源、磁盘、引导配置和旧内核，先模拟安装，保留旧内核；完成安装后重启，并检查 SSH、HTTPS、自动备份和流量守护。不要为更新内核重置流量账本或覆盖数据目录。

带 `apt hold` 的云初始化或微码软件包需要先确认保持锁定的原因，不应批量取消锁定。`npm audit` 只检查 JavaScript 依赖，不能替代操作系统和 Node.js 运行时的更新检查。

## 备案审核期间

使用 `deploy/our-little-planet.service` 启动，网站只监听 `127.0.0.1:3000`。不需要放行公网 3000 端口。通过自己的电脑建立 SSH 隧道预览：

```sh
ssh -N -L 127.0.0.1:3000:127.0.0.1:3000 -i /path/to/deployment-key root@服务器公网IP
```

保持终端运行，然后打开 `http://localhost:3000`。此页面实际运行在服务器上，通过 SSH 加密转发；确认浏览器接受 localhost 的 Secure cookie 后再记录内容。不要用公网明文 HTTP 传递正式口令。

安装前先恢复数据，再构建。Windows 的 `node_modules/`、`.next/` 不能直接当作 Linux 构建产物使用，应在服务器安装依赖并构建。

```sh
systemctl status our-little-planet --no-pager
journalctl -u our-little-planet -n 80 --no-pager
systemctl restart our-little-planet
```

## 每日备份

将 `deploy/our-little-planet-backup.service` 和 `.timer` 安装到 `/etc/systemd/system/`，创建归 `planet` 用户所有、权限为 `0700` 的 `/var/backups/our-little-planet`，然后：

```sh
systemctl daemon-reload
systemctl enable --now our-little-planet-backup.timer
systemctl start our-little-planet-backup.service
systemctl list-timers our-little-planet-backup.timer
```

每天北京时间 04:15 后五分钟内执行一次，生成后做完整性校验，新备份成功后才清理 14 天前的日备份。备份失败可在 `journalctl -u our-little-planet-backup` 查看原因。

这些备份仍在同一服务器上，**服务器到期前必须通过作者后台下载到自己的电脑**。当前没有配置自动异地同步；迁移流程见 [备份与换服务器](backup-and-migration.md)。

## 暂时关机与再次启动

在阿里云控制台正常停止实例，持久云盘上的记录、媒体和配置会保留。停机期间网站无法访问，定时备份也不会执行；包年到期日不因停机顺延。释放实例、删除云盘或重装系统不属于这里的正常关机操作。

当前部署的网站、每日备份定时器和流量保护服务都已启用开机启动。再次启动实例后，它们会自动恢复；备份定时器会补执行错过的任务，流量保护会延续当前月份的账本。确认实例为运行中后，在自己的电脑重新建立 SSH 隧道，即可继续通过 `http://localhost:3000` 预览。需要手动核查时执行：

```sh
systemctl is-active our-little-planet our-little-planet-traffic-guard our-little-planet-backup.timer
```

## 正式开放时

当前服务器已接入 CDT，并安装每月 15 GB 自动暂停与 10 Mbps 发送限速保护。上线前与迁移时须保留对应系统服务、月度账本及应用依赖配置，详见 [公网流量保护](traffic-protection.md)。CDT 免费额度为账号共享，本机保护不等于云端账单硬封顶。

备案通过后再配置域名解析、Nginx HTTPS、页脚备案号及链接。应用继续只监听本机，由 Nginx 转发，安全组只按需要放行 80/443。

备份接口可能需要较长时间准备文件，在 Nginx 中为 `/api/backup` 配置 `proxy_read_timeout 3600s` 和 `proxy_buffering off`。普通媒体上传限制也需按使用需求设定。正式密码、签名密钥和数据库均不能提交 Git。

### 域名、证书与备案号

在 DNS 中把根域名 `@` 和 `www` 的 A 记录指向服务器公网 IPv4，使用免费版解析即可。安全组开放 TCP 80 和 443，保留原有 SSH 规则；3000 端口继续只监听本机。

安装 Nginx 和 Certbot，创建 `/var/www/planet-acme/.well-known/acme-challenge`，并保证这些目录权限为 `0755`。首次签发前，启用替换过域名的 `deploy/nginx-acme.conf.example`，移除默认欢迎页配置，并通过 `nginx -t`。此时 80 端口只提供 ACME 验证目录。

```sh
certbot certonly --webroot -w /var/www/planet-acme \
  --cert-name example.com -d example.com -d www.example.com \
  --non-interactive --agree-tos --register-unsafely-without-email
```

也可以用 `--email 自己的邮箱` 替换不登记邮箱的选项。证书签发完成后，换成 `deploy/nginx.conf.example` 并测试、重载 Nginx。此配置适用于 Nginx 1.25.1+，把 HTTP 和 `www` 统一跳转到根域名 HTTPS，保留流式响应，为备份设置一小时等待时间，并限制登录接口的重复尝试。

将 `deploy/renew-certificate.sh` 安装到 `/etc/letsencrypt/renewal-hooks/deploy/` 并设为可执行，启用 `certbot.timer`。用 `certbot renew --dry-run --run-deploy-hooks --no-random-sleep-on-renew` 验证续签和重载；签发和续签无需购买阿里云证书套餐。

在服务器 `.env.local` 配置 `ICP_RECORD_NUMBER=自己的完整网站备案号`，重启应用后页脚显示号码并链接 `https://beian.miit.gov.cn/`。这是运行时配置，号码变更不需要重新构建。上线后继续办理公安联网备案，审核通过后再添加对应备案信息。

## 修改网站密码

网站使用读者密码和作者口令，不依赖独立用户名。在服务器 `/opt/our-little-planet/.env.local` 修改 `READER_PASSWORD` 或 `AUTHOR_PASSWORD`，执行 `systemctl restart our-little-planet` 即可生效，无需 `npm run build` 或重新上传代码。网站会短暂重启，记录和媒体保留。

修改任一登录密码或 `AUTH_SECRET` 并重启后，读者、作者和彩蛋的旧登录凭证都会失效。普通重启会保留未过期的登录状态。点击「合上本子」会撤销当前设备的会话，已复制的同一凭证也不能再使用，其他设备不受影响。

生产环境启动前会校验 `AUTH_SECRET`、`READER_PASSWORD`、`AUTHOR_PASSWORD`：缺失、为空、仍为公开示例值时拒绝启动，密钥至少需要 32 个字符。六位口令即使配有限流也仍可能被猜中，建议使用更长且不复用的口令。同步更新自己安全保存的部署配置和桌面登录信息，密码与密钥均不提交 Git。

登录会话仅以随机令牌的哈希保存在 `data/auth-sessions.db`，不包含在手账迁移备份中；迁移后重新登录即可。彩蛋密码使用 scrypt 哈希保存，旧数据库在启动时自动迁移；编辑彩蛋时密码留空保留原值。修复前已生成的备份不会被改写，仍需妥善保管。

媒体原文件按区间流式读取，普通直传上传也流式落盘；视频仍支持 2GB，需转码的 HEIC 原图限制为 64MB。上传与登记都校验文件类型和标识，不接受 HTML、SVG。历史 SVG 图片以受限响应提供。访客归属地只显示已有本地缓存，不再将 IP 发送给第三方。全站设置防嵌入、限制 base/object/form 的 CSP 和 `nosniff`；这不是完整的脚本来源白名单。

## 服务器入口保护

公网 TCP 服务为 80（HTTPS 跳转及证书续签）、443（网站）和 22（SSH 维护）。应用 3000 和 DNS 服务只监听本机。未使用 FTP，20/21 端口没有监听；Linux 网站不需要 Windows 远程桌面 3389 安全组规则。

`deploy/ssh-key-only.conf.example` 是密钥登录配置。安装前必须用部署私钥验证新的 SSH 连接成功，保留阿里云控制台应急维护途径，并设置定时回退。安装到 `/etc/ssh/sshd_config.d/00-planet-key-only.conf` 后执行 `sshd -t` 和 `systemctl reload ssh`，再次验证新的密钥连接，最后撤销回退。有效配置应显示 `passwordauthentication no`、`kbdinteractiveauthentication no` 和 `permitrootlogin prohibit-password`；本地 SSH 转发继续可用。

关闭 SSH 密码认证后，远程密码登录会被拒绝，应使用自己的部署私钥。保留服务器系统密码供控制台/VNC应急登录；妥善备份私钥，不能发到 GitHub。端口扫描仍可能发现正常提供服务的端口，密钥认证和访问限制负责阻止未授权登录，不能靠更改端口号替代。

这些设置是基础部署防护，不等于对整个应用完成了全面安全审计。还需持续安装安全更新，保持管理员凭证私密，并定期将数据备份下载到本地。

### 密码连续失败保护

读者 `/api/lock`、作者 `/api/pen` 与彩蛋 `/api/eggs/{id}/unlock` 共用按访问 IP 计数的保护。15 分钟内输错 5 次，该 IP 暂停新的密码登录或彩蛋解锁 15 分钟；解封后再次连续失败，依次延长为 30 分钟、60 分钟，最长 60 分钟。封锁期间重复访问不会延长解封时间。成功的密码验证清除该 IP 的失败历史，24 小时没有失败也会清除；已登录设备的正常访问不受影响。彩蛋解锁只签发对应彩蛋的 cookie，不授予读者或作者权限。

失败计数单独保存在 `data/login-attempts.db`，网站重启不会重置封锁，数据备份无需携带这些临时记录。数据库不保存密码或原始 IP，保存使用签名密钥计算的标识。保护状态不可用时暂停新登录，不静默放行；陈旧记录自动清理，达到记录数量上限时保护既有封锁。

当前应用只监听本机，Nginx 会覆盖 `X-Real-IP`，所以在生产 `.env.local` 设置 `LOGIN_TRUST_PROXY=1`。禁止向公网直接开放应用端口，或在不覆盖客户端头的代理前启用此设置。没有可信代理时留空，不信任客户端提供的 IP，直接开发访问共用本地计数。

同一 Wi-Fi 或共享网络可能共用出口 IP，输错过多会暂时影响该网络里的新登录；等待提示时间即可恢复。换 IP 或分散慢速尝试仍可能绕过按 IP 的限制，所以不要将生日、四位数字等易猜密码作为唯一保护；较长且容易记住的独立短语更稳妥。此方案不增加验证码或其他第三方服务。
