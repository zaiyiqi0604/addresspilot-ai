# 部署到 Cloud Run（评委访问）

> **Windows 上 `gcloud` 装不上？** 改用 **[Railway 部署（不用 gcloud）](./RAILWAY_DEPLOY.md)** — 更适合 Hackathon 快速上线。

目标：得到一个 **HTTPS 公网地址**，评委能打开页面做 Verify → Approve。

---

## 简单版（推荐，3 步）

### 1. 安装并登录 Google Cloud

- 安装 [gcloud CLI](https://cloud.google.com/sdk/docs/install)
- 终端执行：

```bash
gcloud auth login
```

### 2. 准备部署配置

在项目根目录：

```bash
cp .env.cloudrun.example .env.cloudrun
```

用编辑器打开 **`.env.cloudrun`**，至少改这两处：

- `GOOGLE_CLOUD_PROJECT` → 你的 GCP 项目 ID（例如 `addresspilot-hackathon`）
- `MDB_MCP_CONNECTION_STRING` → 从本地能用的 `.env.local` **复制 Atlas 连接串**

其余默认值一般不用动。  
**不要提交** `.env.cloudrun`（已在 `.gitignore`）。

### 3. 一条命令部署

```bash
npm run deploy:cloudrun
```

脚本会自动：

- 启用需要的 GCP API  
- 给 Cloud Run 服务账号 **Vertex AI** 权限  
- 用仓库里的 `Dockerfile` **构建 + 部署**  
- 输出 **Service URL**（形如 `https://addresspilot-ai-xxxxx-uc.a.run.app`）

**首次约 10–15 分钟**，之后更新代码再跑同一条命令即可。

---

## 部署后（1 分钟）

1. 无痕浏览器打开 **Service URL**  
2. Verify → 看到 `engine: adk`、`authMode: vertex`  
3. Approve → MongoDB Atlas `verification_audit` 有新文档  
4. 把 URL 写到 [`JUDGE_REVIEW.md`](./JUDGE_REVIEW.md) 和 Devpost  

---

## 常见问题

| 问题 | 办法 |
|------|------|
| `gcloud: command not found` | 安装 gcloud 并重启终端 |
| Vertex 403 / billing | GCP 控制台给项目 **开通 Billing** |
| Approve 失败 | 检查 `.env.cloudrun` 里 Mongo 串；Atlas **Network Access** 允许外网（测试可用 `0.0.0.0/0`） |
| 第一次打开很慢 | 冷启动正常；需要更快可改脚本里 `--min-instances=1`（略贵） |

---

## 详细手册（可选）

若 `npm run deploy:cloudrun` 失败、需要 Secret Manager 或手动 `gcloud`，见下方附录。

<details>
<summary>附录：手动 gcloud 命令（一般不需要）</summary>

```bash
gcloud config set project YOUR_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com

export REGION=us-central1
export PROJECT_ID=$(gcloud config get-value project)
export IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/addresspilot/addresspilot-ai:latest"

gcloud artifacts repositories create addresspilot --repository-format=docker --location=$REGION || true
gcloud builds submit --tag "$IMAGE"

gcloud run deploy addresspilot-ai \
  --image="$IMAGE" \
  --region="$REGION" \
  --allow-unauthenticated \
  --memory=1Gi --timeout=300 \
  --env-vars-file=.env.cloudrun.deploy.yaml
```

</details>

---

## 费用

评委几天内低频访问：**Cloud Run 多半在免费额度内**；Vertex 按调用计费（与本地相同）。
