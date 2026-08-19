import { NextRequest, NextResponse } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { streamText } from "ai"; // ✅ 引入 streamText
import { createOpenAI } from '@ai-sdk/openai'; // ✅ 引入 createOpenAI
import { AIMessage, ChatMessage, HumanMessage } from "@langchain/core/messages";
import { OpenAIEmbeddings } from "@langchain/openai";
import { UpstashVectorStore } from "@/app/vectorstore/UpstashVectorStore";

export const runtime = "edge";

const redis = Redis.fromEnv();
const ratelimit = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(1, "10 s"),
});

type MessagePart = { type: string; text?: string;[key: string]: unknown; };
type UiMessageBody = { role: "system" | "user" | "assistant"; content?: string; parts?: MessagePart[];[key: string]: unknown; };

const extractTextFromMessage = (message: UiMessageBody) => {
    if (typeof message.content === "string") return message.content;
    if (!Array.isArray(message.parts)) return "";
    return message.parts
        .filter((part): part is MessagePart => part?.type === "text" && typeof part.text === "string")
        .map((part) => part.text)
        .join("");
};

const convertVercelMessageToLangChainMessage = (message: UiMessageBody) => {
    const text = extractTextFromMessage(message);
    if (message.role === "user") return new HumanMessage(text);
    else if (message.role === "assistant") return new AIMessage(text);
    else return new ChatMessage(text, message.role);
};

const formatLangChainMessageContent = (message: HumanMessage | AIMessage | ChatMessage): string => {
    const content = message.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
        return content
            .map((block) => typeof block === "string" ? block : typeof block?.text === "string" ? block.text : "")
            .join("");
    }
    return "";
};

const isUiMessageBody = (value: unknown): value is UiMessageBody => {
    return (
        typeof value === "object" && value !== null &&
        (value as Record<string, unknown>).role !== undefined &&
        ["system", "user", "assistant"].includes((value as Record<string, unknown>).role as string)
    );
};

export async function POST(req: NextRequest) {
    try {
        const ip = req.headers.get("x-forwarded-for") ?? "127.0.0.1";
        const { success } = await ratelimit.limit(ip);
        if (!success) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });

        const body = await req.json() as unknown;
        const messages = Array.isArray((body as { messages?: unknown }).messages)
            ? ((body as { messages?: unknown }).messages as unknown[]).filter(
                (message): message is UiMessageBody => isUiMessageBody(message) && (message.role === "user" || message.role === "assistant")
            )
            : [];

        if (messages.length === 0) return NextResponse.json({ error: "No user or assistant messages found." }, { status: 400 });

        const previousMessages = messages.slice(0, -1).map(convertVercelMessageToLangChainMessage);
        const currentMessageContent = extractTextFromMessage(messages[messages.length - 1]);

        const embeddings = new OpenAIEmbeddings({
            openAIApiKey: process.env.ZHIPU_API_KEY,
            modelName: "embedding-3",
            configuration: { baseURL: "https://open.bigmodel.cn/api/paas/v4" },
        });

        const vectorstore = new UpstashVectorStore(embeddings);
        const documents = await vectorstore.similaritySearch(currentMessageContent, 10);
        const context = (documents.map((doc) => doc.pageContent)).join("\n");

        const AGENT_SYSTEM_TEMPLATE = `
You are an artificial intelligence assistant named HealthAssistant, providing systematic and data-driven health information.
Begin your answers with a greeting and end with a relevant health tip.
Your responses should be precise and factual, with an emphasis on using the context provided and providing urls from the context all the time.
Don't repeat yourself in responses, and if an answer is unavailable in the retrieved content, state that you don't know.
Now, answer the message below:
${currentMessageContent}
Based on the context below:
${context}
And the previous messages:
${previousMessages.map(formatLangChainMessageContent).join("\n")}
`;

        // ✅ 官方推荐写法：直接配置 DeepSeek 为 OpenAI 兼容接口
        const deepseek = createOpenAI({
            apiKey: process.env.DEEPSEEK_API_KEY,
            baseURL: 'https://api.deepseek.com/v1',
        });

        // ✅ 使用 streamText 调用
        const result = streamText({
            model: deepseek('deepseek-chat'),
            prompt: AGENT_SYSTEM_TEMPLATE,
        });

        // ✅ 返回官方的 UI Message Stream 响应
        // 这个方法会自动生成完美适配前端 useChat v5 的流格式和生命周期标记
        return result.toUIMessageStreamResponse();

    } catch (e) {
        console.error("Caught error:", e);
        if (e instanceof Error) {
            console.error("Error message:", e.message);
            console.error("Error stack:", e.stack);
        } else {
            console.error("Unknown error:", String(e));
        }
        return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
    }
}
