// streamObject: Vercel AI SDK 提供的核心函数，专门用于生成结构化的 JSON 对象
import { streamObject, type LanguageModel } from 'ai';

// createOpenAI: Vercel AI SDK 的适配器，用来连接兼容 OpenAI 接口的模型（这里接 DeepSeek）
import { createOpenAI } from '@ai-sdk/openai';

// z: Zod 库，用来定义数据格式。你可以把它理解成 “TypeScript 的运行时校验器”
import { z } from 'zod';

/**
 * 1. 定义数据结构
 */
// 这里定义了我们希望 AI 返回的 JSON 长什么样。
// 就像你在 TypeScript 里定义 interface，但 Zod 让 AI 能读懂它。
const ReportSchema = z.object({
    // symptom_summary: 字符串类型。.describe() 是写给 AI 看的提示，告诉它这个字段该填什么。 症状总结
    symptom_summary: z.string().describe('对用户描述症状的精炼总结'),
    // z.array(z.string()): 字符串数组。对应前端的 string[] 可能的原因
    possible_causes: z.array(z.string()).describe('列出可能的病因或诱因'),
    // 就诊建议
    suggestion: z.enum(['休息观察', '门诊就医', '急诊就医']).describe('就医 urgency 等级'),
    // // .optional(): 表示这个字段是可选的，AI 可以不填
    // risk: z.string().optional().describe('是否存在风险或阻塞？如果没有可以不填'),
    // 生活建议
    life_tips: z.array(z.string()).describe('日常生活中的缓解建议'),
});

/**
 * 2. 初始化模型
 */
// 初始化 DeepSeek 模型实例
// 这里的配置和原有的 route.ts 保持一致，确保能连通
const deepseek = createOpenAI({
    apiKey: process.env.DEEPSEEK_API_KEY, // 从环境变量读取 Key
    baseURL: 'https://api.deepseek.com/v1' , // DeepSeek 的 API 地址
    // baseURL: 'https://api.deepseek.com' , // DeepSeek 的 API 地址
});

/**
 * 3. 处理前端请求
 */
// next.js 的post接口函数
export async function POST(req: Request) {
    try {
        // 1. 解析前端传来的 JSON 数据
        const { prompt } = await req.json();
        // 2. 调用 AI SDK 的 streamObject 方法
        const result = streamObject({
            // model: 指定使用的模型，这里用 DeepSeek 的通用对话模型
            // model: deepseek('deepseek-chat') as unknown as LanguageModel,
            model: deepseek('deepseek-v4-flash') as unknown as LanguageModel,
            // schema: 传入刚才定义的 Zod 结构，AI 会强制按照这个结构输出
            schema: ReportSchema,
            // prompt: 给 AI 的具体指令。
            // 这里我们用最简单的 Prompt 工程：指令 + 用户数据
            prompt: `你是一个专业的医疗分诊助手。请根据用户的症状描述，生成一份结构化的分诊建议。
                注意：你的建议仅供参考，不能替代医生诊断。

                用户症状描述：
                "${prompt}"
            `,
            // temperature: 控制随机性。0 表示尽可能确定、不发散，适合这种提取任务
            temperature: 0, 
        });
        // 3. 返回流式响应
        // toTextStreamResponse(): 将生成的 JSON 对象以流的形式返回给前端
        // 这样前端可以实时看到 JSON 的一个个字段蹦出来，而不是等半天一次性出现
        return result.toTextStreamResponse();
    } catch (error) {
        // 简单的错误处理
        console.error("生成周报失败:", error);
        return new Response(JSON.stringify({ error: '生成失败' }), { status: 500 });
    }
}