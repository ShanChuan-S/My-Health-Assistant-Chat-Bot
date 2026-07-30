/* eslint-disable @typescript-eslint/no-unused-vars */
import { VectorStore } from "@langchain/core/vectorstores";
import { Document } from "@langchain/core/documents";
import { Index } from "@upstash/vector";
import { maximalMarginalRelevance } from "@langchain/core/utils/math";


export class UpstashVectorStore extends VectorStore {
  _vectorstoreType() {
    return "upstash";
  }

  constructor(embeddings) {
    super(embeddings);

    this.index = new Index({
      // 修改了这里：和 .env 里的变量名保持一致
      url: process.env.UPSTASH_VECTOR_REST_URL,
      token: process.env.UPSTASH_VECTOR_REST_TOKEN,
    });
  }

  async similaritySearchVectorWithScore(query, k, filter) {
    const result = await this.index.query({
        vector: query,
        topK: k,
        includeVectors: false,
        includeMetadata: true,
    });

    const results = [];
    for (let i = 0; i < result.length; i++) {
        const metadata = result[i]?.metadata;
        // 关键修改：从 metadata.text 提取内容，而非 metadata.content
        const content = metadata?.text;
        if (content) {
            results.push([
                new Document({
                    pageContent: content,
                }),
            ]);
        }
    }

    return results;
  }

  async maxMarginalRelevanceSearch(query, options) {
    const queryEmbedding = await this.embeddings.embedQuery(query);
    const result = await this.index.query({
      vector: queryEmbedding,
      topK: options.fetchK ?? 20,
      includeVectors: true,
      includeMetadata: true,
    });
    const embeddingList = result.map((r) => r.vector)

    const mmrIndexes = maximalMarginalRelevance(
      queryEmbedding,
      embeddingList,
      options.lambda,
      options.k
    );
    const topMmrMatches = mmrIndexes.map((idx) => result[idx]);

    const results = [];
    for (let i = 0; i < topMmrMatches.length; i++) {
      results.push(
        new Document({
          pageContent: JSON.stringify(topMmrMatches[i]?.metadata) || "",
        }),
      );
    }

    return results;
  }
}
