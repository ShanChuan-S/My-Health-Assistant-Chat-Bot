这里为您整理了本次从数据存储到大模型流式输出的完整排错过程，梳理成了一份结构清晰的 Markdown 文档，包含了所有流程的细节和报错记录。
***
# 健康助手 RAG 链路排错全流程记录
## 一、 背景
在开发基于 Vercel AI SDK、Upstash Vector 和 DeepSeek 的 RAG 健康助手时，前端一直显示 `An error occurred.`。为定位问题，我们从最底层的爬虫数据存储开始，逐步向上排查至 API 流式响应层。
## 二、 整体流程梳理
整个 RAG 链路分为以下三个核心阶段，排错过程严格按照数据流自底向上进行：
1. **数据存储流程**：Scrapy 爬虫抓取网页文本 -> 切分 Chunk -> 存入 Upstash Vector 数据库。
2. **数据检索流程**：Next.js 后端接收用户问题 -> 向 Upstash 发起相似度查询 -> 提取匹配的文本上下文。
3. **大模型响应流程**：将拼接好的 Prompt 发送给 DeepSeek -> 流式返回给前端。
---
## 三、 流程拆解与报错复盘
### 流程 1：数据存储 (Scrapy -> Upstash)
**初始操作**：修改 `get_content_and_store.py` 脚本，尝试在存储文本块时附加 `content` 和 `link` 的元数据。
#### 报错 1：直接运行 Python 脚本失败
* **错误表现**：尝试使用 `python health_scraper/get_content_and_store.py` 运行爬虫无反应或报错。
* **原因分析**：该脚本是一个 Scrapy Spider，不是普通的独立 Python 脚本，不能直接通过 `python` 命令执行。
* **解决方案**：必须通过 Scrapy 命令或 Docker Compose 启动。因为项目本身在 Docker 环境中，所以应在项目目录下使用：
  ```bash
  docker compose up --build
  ```
#### 报错 2：传参不匹配引发 TypeError
* **错误表现**：运行爬虫后终端报错：
  ```text
  TypeError: add() got an unexpected keyword argument 'metadatas'
  ```
* **原因分析**：在调用 `UpstashVectorStore` 的 `add` 方法时，按照 Langchain 的习惯使用了复数形式的 `metadatas` 参数，但该自定义封装的类只接受单数形式的 `metadata` 参数。
* **解决方案**：修改 `health_scraper/spiders/get_content_and_store.py` 中的 `vectorstore.add` 调用：
  ```python
  # 将 metadatas 改为 metadata
  self.vectorstore.add(
      ids=[str(uuid.uuid4())[:8] for _ in documents],
      documents=documents,
      metadata=[{"content": doc, "link": response.url} for doc in documents],
  )
  ```
---
### 流程 2：数据检索 (Next.js -> Upstash)
**初始现象**：爬虫运行成功，但前端提问后，终端打印 `Retrieved documents count: 0` 且 `First document content: undefined`。
#### 报错 3：Upstash 返回结构与代码提取字段不匹配
* **排查过程**：在 `app/vectorstore/UpstashVectorStore.js` 的 `similaritySearchVectorWithScore` 方法中加入打印语句：
  ```javascript
  console.log("Upstash query result:", result);
  console.log("Metadata for result", i, ":", metadata);
  ```
* **错误表现**：终端打印显示 Upstash **确实查到了 10 条数据**，但是 `metadata` 对象里的字段名是 `text`，而不是我们在爬虫中理论存储的 `content`。
  ```text
  Metadata for result 0 : {
    text: 'Some people who develop cellulitis have no obvious...',
    url: 'https://www.health.harvard.edu/blog/...'
  }
  ```
* **原因分析**：Upstash 在底层处理时，将文档内容默认映射到了 `metadata.text` 字段，但我们的检索代码尝试读取 `metadata.content`，导致提取失败返回 `undefined`，并最终导致后续匹配数为 0。
* **解决方案**：修改 `UpstashVectorStore.js`，将提取字段改为 `metadata?.text`：
  ```javascript
  const content = metadata?.text; // 从 content 改为 text
  if (content) {
      results.push([
          new Document({ pageContent: content }),
      ]);
  }
  ```
* **阶段成果**：修改后重新提问，终端成功打印 `Retrieved documents count: 10`，并输出了长达数千字的蜂窝织炎相关医学上下文。
---
### 流程 3：大模型流式响应 (Next.js -> DeepSeek)
**初始现象**：上下文检索成功了，但前端浏览器请求接口依然返回 `3:"An error occurred."`。
#### 报错 4：流式错误被隐藏
* **错误表现**：前端固定返回 `3:"An error occurred."`，但终端没有任何 DeepSeek API 的具体报错信息。
* **原因分析**：Vercel AI SDK 默认出于安全考虑，隐藏了流式输出阶段产生的真实错误细节。
* **排查动作**：修改 `app/api/route.tsx`，强制暴露真实错误，并补全 Base URL 的 `/v1` 后缀：
  ```typescript
  const deepseek = createOpenAI({
      apiKey: process.env.DEEPSEEK_API_KEY,
      baseURL: 'https://api.deepseek.com/v1', 
  });
  // ... streamText 调用 ...
  return result.toDataStreamResponse({
      getErrorMessage: (error: unknown) => {
          console.error("DeepSeek Stream Error:", error);
          if (error instanceof Error) return error.message;
          return String(error);
      }
  });
  ```
#### 报错 5：DeepSeek 账户余额不足 (根因确认)
* **错误表现**：加入上述代码后，终端终于打印出真实的错误对象：
  ```text
  DeepSeek Stream Error: AI_APICallError: Insufficient Balance
  ...
  statusCode: 402,
  responseBody: '{"error":{"message":"Insufficient Balance","type":"unknown_error","param":null,"code":"invalid_request_error"}}',
  ```
* **原因分析**：所有的 RAG 逻辑（爬虫存储、向量检索、上下文拼接）全部正常。唯一阻塞点在于 DeepSeek API Key 对应的账户**余额为 0**，导致请求打到 DeepSeek 服务器时被以 402 状态码拒绝。
* **解决方案**：登录 DeepSeek 开放平台，进入账户充值页面进行余额充值。充值后无需修改任何代码，即可直接正常对话。
---
## 四、 总结与避坑指南
通过本次排错，可以总结出 RAG 链路开发的几个关键避坑点：
1. **自定义 Vector Store 的字段对齐**：当爬虫存储的字段与检索端期望的字段不一致时（如 `content` vs `text`），会导致数据虽然存进去了，但读出来是 `undefined`。必须在中间层做好字段映射。
2. **大模型 API 隐藏错误的暴露**：在使用 Vercel AI SDK (`streamText` + `toDataStreamResponse`) 时，遇到 `3:"An error occurred."` 一定要先配置 `getErrorMessage` 把真实错误抛出来，否则会陷入盲人摸象。
3. **接口鉴权与余额排查**：当代码确认无误、日志拼接正常，但流式响应依然失败时，第一时间检查 LLM 服务商控制台的 API Key 状态和**账户余额**。
