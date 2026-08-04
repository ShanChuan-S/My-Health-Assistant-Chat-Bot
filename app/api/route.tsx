import { NextRequest, NextResponse } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { streamText, generateText } from "ai";
import { AIMessage, ChatMessage, HumanMessage } from "@langchain/core/messages";
import { OpenAIEmbeddings } from "@langchain/openai";
import { UpstashVectorStore } from "@/app/vectorstore/UpstashVectorStore";
import { createOpenAI } from '@ai-sdk/openai';

export const runtime = "edge";

const redis = Redis.fromEnv();
const ratelimit = new Ratelimit({
    redis: redis,
    limiter: Ratelimit.slidingWindow(1, "10 s"),
});

const convertVercelMessageToLangChainMessage = (message: { role: string; content: string }) => {
    if (message.role === "user") {
        return new HumanMessage(message.content);
    } else if (message.role === "assistant") {
        return new AIMessage(message.content);
    } else {
        return new ChatMessage(message.content, message.role);
    }
};

export async function POST(req: NextRequest) {
    try {
        const ip = req.headers.get("x-forwarded-for") ?? "127.0.0.1";
        const { success } = await ratelimit.limit(ip);

        if (!success) {
            return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
        }

        const body = await req.json();
        const messages = (body.messages ?? []).filter(
            (message: { role: string; content: string }) => message.role === "user" || message.role === "assistant"
        );
        const previousMessages = messages.slice(0, -1).map(convertVercelMessageToLangChainMessage);
        const currentMessageContent = messages[messages.length - 1].content;

        // 打印用户问题，确认问题被正确接收
        console.log("User question:", currentMessageContent);

        const embeddings = new OpenAIEmbeddings({
            openAIApiKey: process.env.ZHIPU_API_KEY,
            modelName: "embedding-3",
            dimensions: 1536,
            configuration: {
                baseURL: "https://open.bigmodel.cn/api/paas/v4",
            },
        });

        const vectorstore = new UpstashVectorStore(embeddings);
        // const documents = await vectorstore.similaritySearch(currentMessageContent, 6);
        const documents = await vectorstore.similaritySearch(currentMessageContent, 10); // 增加到 10


        // 打印检索到的文档数量和内容，确认检索是否成功
        console.log("Retrieved documents count:", documents.length);
        console.log("First document content:", documents[0]?.pageContent);

        const context = (documents.map((doc) => doc.pageContent)).join("\n");
        console.log("Context for DeepSeek:", context);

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
${previousMessages.map((message: ChatMessage) => message.content).join("\n")}
`;

        const deepseek = createOpenAI({
            apiKey: process.env.DEEPSEEK_API_KEY,
            baseURL: 'https://api.deepseek.com/v1',
        });

        const result = streamText({
            model: deepseek('deepseek-chat'),
            prompt: AGENT_SYSTEM_TEMPLATE,
        });

        // return result.toDataStreamResponse();
        return result.toDataStreamResponse({
            getErrorMessage: (error: unknown) => {
                console.error("DeepSeek Stream Error:", error);
                if (error instanceof Error) {
                    return error.message;
                }
                return String(error);
            }
        });

    } catch (e) {
        // 强制打印错误详情，包括错误类型和堆栈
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

