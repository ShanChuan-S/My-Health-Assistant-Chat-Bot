import { createOpenAI } from '@ai-sdk/openai'

// createOpenAI({...})：告诉 AI SDK，“我要创建一个 OpenAI 兼容的客户端，但不要连 OpenAI 官方，而是连智谱的服务器（open.bigmodel.cn），用智谱的 key”

// 创建一个指向智谱的 OpenAI 兼容实例
export const zhipu = createOpenAI({
  apiKey: process.env.ZHIPU_API_KEY!,
  baseURL: 'https://open.bigmodel.cn/api/paas/v4',
})


// zhipu.embedding('embedding-3')：从这个客户端里取出 embedding 功能，指定模型名为 embedding-3（和爬虫侧完全一致）
// 导出 embedding 模型，和爬虫侧用的 embedding-3 保持一致
export const embeddingModel = zhipu.embedding('embedding-3')
