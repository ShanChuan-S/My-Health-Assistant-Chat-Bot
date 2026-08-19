import { createOpenAI } from '@ai-sdk/openai'

interface GlobalWithAiSdkDefaultProvider {
  AI_SDK_DEFAULT_PROVIDER?: unknown
}

const globalWithProvider = globalThis as unknown as GlobalWithAiSdkDefaultProvider

// createOpenAI({...})：告诉 AI SDK，“我要创建一个 OpenAI 兼容的客户端，但不要连 OpenAI 官方，而是连智谱的服务器（open.bigmodel.cn），用智谱的 key”

// 创建一个指向智谱的 OpenAI 兼容实例
export const zhipu = createOpenAI({
  apiKey: process.env.ZHIPU_API_KEY!,
  baseURL: 'https://open.bigmodel.cn/api/paas/v4',
})

if (typeof globalThis !== 'undefined' && !globalWithProvider.AI_SDK_DEFAULT_PROVIDER) {
  globalWithProvider.AI_SDK_DEFAULT_PROVIDER = zhipu
}

// zhipu.embedding('embedding-3')：从这个客户端里取出 embedding 功能，指定模型名为 embedding-3（和爬虫侧完全一致）
// 导出 embedding 模型 id，确保 ai.embed 使用全局 provider 解析到智谱。
export const embeddingModel = zhipu.embedding('embedding-3');
