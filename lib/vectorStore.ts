/**
 * 这个函数是连接“用户问题”和“知识库”的桥梁。它的工作流程是：
 * 1. 接收用户的问题（比如 “What is cellulitis?”）
 * 2. 调用上一步建好的智谱客户端，把这个问题转成 1536 维的向量
 * 3. 拿着这个向量去 Upstash 数据库里面找最相似的 4 条文章片段
 * 4. 把找到的片段返回给 route.tsx 去拼装给 DeepSeek
 */
import { Index } from '@upstash/vector'
import { embed } from 'ai'
import { embeddingModel } from './zhipu'

// 初始化 Upstash Vector 客户端
const index = new Index({
  url: process.env.UPSTASH_VECTOR_REST_URL!,
  token: process.env.UPSTASH_VECTOR_REST_TOKEN!,
})

// 把用户问题转成向量，再去 Upstash 里查相似内容
export async function findRelevantContent(query: string, k = 4) {
  // 第一步：用智谱 embedding-3 把用户的问题转成向量
  const { embedding } = await embed({
    model: embeddingModel,
    value: query,
  })

  // 第二步：拿这个向量去 Upstash Vector 里查最相似的 k 条
  const result = await index.query({
    vector: embedding,
    topK: k,
    includeMetadata: true,
  })

  return result
}
