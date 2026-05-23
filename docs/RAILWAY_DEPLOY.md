# 部署到 Railway（不用装 gcloud）

**仓库：** [github.com/zaiyiqi0604/addresspilot-ai](https://github.com/zaiyiqi0604/addresspilot-ai)

**适合：** Windows 上 Cloud Run / `gcloud` 装不上，但你 **已有 Railway 账号**。

> **重要：** GitHub 上目前几乎只有 `LICENSE`，需要先把**本地完整代码 push 到 `main`**，Railway 才能部署。见下方 **第 0 步**。

---

## 第 0 步：把代码推到 GitHub（必做）

本地项目根目录（PowerShell 或 Git Bash）：

```bash
git remote add origin https://github.com/zaiyiqi0604/addresspilot-ai.git
# 若已有 origin 但地址不对：git remote set-url origin https://github.com/zaiyiqi0604/addresspilot-ai.git

git add .
git commit -m "AddressPilot hackathon app with Railway/Cloud Run deploy"
git branch -M main
git push -u origin main
```

**不要提交：** `.env.local`、`*-e5120a290b40.json`（已在 `.gitignore`）。

推送后在 GitHub 应能看到 `Dockerfile`、`src/`、`railway.toml` 等。

---

## 第 1 步：Railway 连 GitHub

1. 登录 [railway.app](https://railway.app)
2. **New Project** → **Deploy from GitHub repo**
3. 若首次使用：点 **Configure GitHub App**，授权访问 `zaiyiqi0604/addresspilot-ai`
4. 选择仓库 **`addresspilot-ai`** → Deploy

Railway 会读根目录 **`railway.toml`** + **`Dockerfile`** 自动构建（约 10–15 分钟）。

---

## 第 2 步：公网域名

1. 点进刚创建的 **Service**
2. **Settings** → **Networking** → **Generate Domain**
3. 得到例如 `https://addresspilot-ai-production-xxxx.up.railway.app`

---

## 第 3 步：环境变量（Variables）

Service → **Variables** → **Raw Editor**，粘贴下面结构，**把占位符换成你 `.env.local` 里的真实值**：

```env
GOOGLE_GENAI_USE_VERTEXAI=true
GOOGLE_CLOUD_PROJECT=addresspilot-hackathon
GOOGLE_CLOUD_LOCATION=us-central1
HACKATHON_STRICT_MODE=true
GOOGLE_AI_MODEL=gemini-2.5-flash
MDB_MCP_READ_ONLY=false
MONGODB_MCP_COMMAND=mongodb-mcp-server
MONGODB_MCP_TOOL=insert-many
MONGODB_AUDIT_DATABASE=addresspilot
MONGODB_AUDIT_COLLECTION=verification_audit
MDB_MCP_CONNECTION_STRING=mongodb+srv://USER:PASS@cluster.mongodb.net/addresspilot?retryWrites=true&w=majority
```

**`GOOGLE_SERVICE_ACCOUNT_JSON`（单独一条，值 = 整段 JSON）：**

- 打开本地 `addresspilot-hackathon-e5120a290b40.json`（或 GCP 下载的密钥）
- Railway → **New Variable** → Name: `GOOGLE_SERVICE_ACCOUNT_JSON`
- Value: **粘贴 JSON 全文**（Railway 支持多行；也可压缩成一行）

保存后 Railway **自动重新部署**。

对照模板：[`.env.railway.example`](../.env.railway.example)

| Variable | 说明 |
|----------|------|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 服务账号 JSON **全文**（Vertex 用） |
| `MDB_MCP_CONNECTION_STRING` | 与本地 `.env.local` 相同 |
| 其余 | 见上 Raw Editor 块 |

**不要设** `ADDRESSPILOT_API_SECRET`（评委浏览器无法带 header）。

---

## 第 4 步：自测 + 提交评委链接

1. 无痕打开 **Generated Domain**
2. Verify → 页面显示 `engine: adk`、`authMode: vertex`
3. Approve → Atlas `verification_audit` 有新文档
4. URL 写入 [`JUDGE_REVIEW.md`](./JUDGE_REVIEW.md) 和 Devpost

---

## 和 Cloud Run 比

| | Railway | Cloud Run |
|---|---------|-----------|
| 本机要装 gcloud | **否** | 是 |
| Vertex 凭证 | 环境变量里贴 **服务账号 JSON** | 服务账号自动（ADC） |
| 和别的项目共用 $5 | 是 | 否（单独 GCP 账单） |
| 评委测试 | **够用** | 更稳 |

Hackathon 评委只测几天 → **Railway 完全可行**。

---

## 常见问题

| 问题 | 处理 |
|------|------|
| 构建失败 | 看 Railway **Deploy Logs**；本地先 `npm run build` 确认能通过 |
| Vertex 403 | GCP 项目 **Billing** 已开；JSON 对应账号有 **Vertex AI User** |
| MCP 失败 | Atlas **Network Access** 允许 `0.0.0.0/0`（测试用） |
| 和别的 Railway 项目抢 $5 | 评委期可 **暂停** 其它服务，或接受偶尔冷启动慢 |
| 不要 API 门禁 | **不要**设 `ADDRESSPILOT_API_SECRET` |

---

## 仍想用 Cloud Run？

见 [`CLOUD_RUN_DEPLOY.md`](./CLOUD_RUN_DEPLOY.md)（需本机 `gcloud` 正常）。

Windows 若 `winget install Google.CloudSDK` 卡住：用 **管理员**运行 [GoogleCloudSDKInstaller.exe](https://cloud.google.com/sdk/docs/install#windows)，装完 **新开终端** 再试。
