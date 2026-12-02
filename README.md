# 行途

行途是一个本机旅行规划工作台。它把出行需求和收藏帖变成带来源的行程，按平台实价筛选酒店，主动找沿途美食，并在车票未开售时提供有出处的预算估算。

## 运行

准备 Node.js 22 或更新版本，以及已登录的 Codex CLI。在本目录运行：

```sh
node app.mjs
```

Windows 也可双击「启动行途.cmd」。打开命令行给出的本机地址，用户名为 `travel`，密码在启动时显示。默认端口为 17642，被占用时自动换用空闲端口。

如果 CLI 不在 PATH，设置 `TRAVEL_CODEX_EXE` 为可执行文件路径。模型由 `TRAVEL_CODEX_MODEL` 配置，请选择当前账户支持的模型。使用「下载行程 Markdown」可将内容带到其他软件。界面草稿存于当前浏览器，规划请求由本机 Codex CLI 发送给其配置的模型服务。

## 与 TREK 的功能对照

| 能力 | 行途当前状态 |
| --- | --- |
| 生成行程与预算 | 已有本机 Codex 集成、结果预览和 Markdown 导出 |
| 中国出行场景 | 已有公开来源研究流程，覆盖火车可比价、平台酒店控价和沿途餐厅 |
| 地图与路线 | 下一阶段加入结构化地点、时间轴和地图联动 |
| 多人协作与预订管理 | 待实现 |
| 离线 PWA、SSO、MCP 服务 | 待实现 |

对照来源见 [TREK 项目](https://github.com/liketrek/TREK)。行途的优先目标是让攻略线索、真实报价和可执行行程形成可核对的链路。可用多人铁路游、限价酒店和未开售票价三个场景评估结果是否有可靠来源、是否满足限制以及每日安排是否可执行。

## 项目结构

- `index.html` 提供表单、行程预览和导出。
- `app.mjs` 提供回环地址服务、访问密码和本机 Codex 调用。
- `planner.md` 提供随项目分发的旅行规划规则。

## 云端部署和发放账号

使用 [Deploy to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fwowower%2Ftravel-workspace) 连接 GitHub 仓库并创建 Blueprint。Render 会在服务的 Environment 页面生成 `TRAVEL_BOOTSTRAP_PASSWORD`，用账号 `owner` 和该密码登录。试用版的用户自带 API 密钥，创建服务时无需配置站长的 API 密钥。用下面的命令给每位获邀用户生成随机密码和哈希。

    node invite.mjs alice

将每位用户的哈希合并到 TRAVEL_ACCOUNTS_JSON 这个 JSON 对象，例如 {"alice":"该用户的哈希值"}。更新后重启服务。只通过私下渠道将登录名和密码发给申请者。移除某个用户的条目并重启即可撤销访问。请通过 HTTPS 提供服务。

访客可以在首页看到申请邮箱 3639170981@qq.com。线上自带额度使用用户自己的 OpenAI API 密钥。服务只为当前请求转发密钥。使用自己的 Codex 账号时，在自己的设备上登录 Codex CLI 并运行本机版。

### 手动充值

配置部署者的 `OPENAI_API_KEY`，并设置 `TRAVEL_CREDITS_DB` 指向持久化磁盘中的 SQLite 文件，例如 `/data/credits.sqlite`。应用进程需要对该目录有写权限。确认收款后，由管理员在服务器上对同一个数据库执行：

    node credits.mjs /data/credits.sqlite alice 10

这会给 alice 加 10 次。每次通过校验并向模型提交的付费请求原子扣减一次。提交后的失败也会扣次，管理员可以人工补回。启用付费功能的托管服务需要可持久化磁盘，默认免费版配置仅支持用户自带 API 密钥。收款、确认和充值目前由管理员操作。

自行使用 Docker 部署时，对容器设置同样两个环境变量，将 17642 端口映射到服务器的回环地址并配置 HTTPS 反向代理。

项目使用 [MIT 许可证](LICENSE)。
