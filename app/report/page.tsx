'use client'; // Next.js 客户端组件标记

// useObject: AI SDK 提供的 React Hook，专门用于处理流式 JSON 对象
// 用法类似于 useChat，但它返回的是 object 而不是 messages
import { useObject } from '@ai-sdk/react';

// Zod: 必须在组件里也引用一次，用来告诉 TypeScript 这个 object 到底是什么类型
import { z } from 'zod';

const ReportPage = () => {
    /**
     * 1. 核心逻辑： useObject Hook
     */
    const { object, submit, isLoading } = useObject({
        // api: 后端接口地址，对应刚才新建的 route.ts
        api: '/api/report',
        // schema: 这里也要传 Zod 结构。
        // 作用：让 TypeScript 知道 object 里的字段有哪些，方便你在下面写代码时有类型提示
        schema: z.object({
            symptom_summary: z.string(),
            possible_causes: z.array(z.string()),
            suggestion: z.enum(['休息观察', '门诊就医', '急诊就医']),
            life_tips: z.array(z.string()),
        }),
        // onFinish: 当流式传输完全结束时的回调（可选）
        onFinish: ({ object }) => {
            console.log("生成完毕:", object);
        }
    });

    /**
     * 2. 辅助函数：模拟点击按钮提交
     */
    const handleTest = () => {
        // submit() 接受一个对象，对应后端 req.json() 解析出来的结构
        // 这里我们传一个固定的口语化字符串进去测试
        submit({ 
            prompt: '这周主要是把登录页切图做完了，修了三个Bug，特别是那个顽固的样式错位问题搞定了。下周打算开始搞首页的改版，可能要找UI对一下设计稿。' 
        });
    };

    /**
     * 3. 渲染 UI
     */
    return (
        <div style={{ padding: '40px', maxWidth: '800px', margin: '0 auto' }}>
            <h1 style={{ marginBottom: '20px' }}>📋 智能周报生成器</h1>

            {/* 按钮区域 */}
            <div style={{ marginBottom: '20px' }}>
                <button
                    onClick={handleTest}
                    // 禁用逻辑：加载中时防止重复点击
                    disabled={isLoading}
                    style={{
                        padding: '10px 20px',
                        backgroundColor: isLoading ? '#ccc' : '#0070f3',
                        color: 'white',
                        border: 'none',
                        borderRadius: '5px',
                        cursor: 'pointer'
                    }}
                >
                    {isLoading ? '正在生成...' : '模拟生成周报'}
                </button>
            </div>

            {/* 结果展示区域 */}
            <div style={{
                border: '1px solid #ddd',
                padding: '20px',
                borderRadius: '8px',
                minHeight: '200px',
                backgroundColor: '#f9f9f9'
            }}>
                {object ? (
                    // 如果 object 有数据，展示结构化信息
                    <div>
                        {/* 字段 1: 总结 */}
                        <div style={{ marginBottom: '10px' }}>
                            <h3>📝 症状总结：</h3>
                            {/* 注意：因为是流式，object.symptom_summary 可能一开始是 undefined，所以用 ?. */}
                            <p>{object.symptom_summary}</p>
                        </div>

                        {/* 字段 2: 可能的原因 */}
                        <div style={{ marginBottom: '10px' }}>
                            <h3>🔍 可能的原因：</h3>
                            <ul>
                                {/* 数组也要用 ?. 确保安全，避免渲染报错 */}
                                {object.possible_causes?.map((cause, index) => (
                                    <li key={index}>{cause}</li>
                                ))}
                            </ul>
                        </div>

                        {/* 字段 3: 就诊建议 */}
                        <div style={{ marginBottom: '10px' }}>
                            <h3>📅 就诊建议：</h3>
                            <ul>
                                {object.suggestion && (
                                    <li>{object.suggestion}</li>
                                )}
                            </ul>
                        </div>

                        {/* 字段 4: 生活建议 */}
                        <div style={{ marginBottom: '10px' }}>
                            <h3>💡 生活建议：</h3>
                            <ul>
                                {object.life_tips?.map((tip, index) => (
                                    <li key={index}>{tip}</li>
                                ))}
                            </ul>
                        </div>

                        {/* 字段 5:  风险 (可选) */}
                        {/* {object.risk && (
                            <div style={{ color: 'red' }}>
                                <h3>⚠️ 风险：</h3>
                                <p>{object.risk}</p>
                            </div>
                        )} */}
                    </div>
                ) : (
                    // 初始状态提示
                    <p style={{ color: '#888' }}>点击上方按钮，AI 将自动把口语描述转成结构化周报...</p>
                )}
            </div>
        </div>
    );
}

export default ReportPage;