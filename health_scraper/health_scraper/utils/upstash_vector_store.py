from typing import List
from openai import OpenAI
from upstash_vector import Index
from dotenv import load_dotenv
import os

class UpstashVectorStore:
    def __init__(
        self,
        url: str,
        token: str
    ):
        load_dotenv()
        # 修改为使用智谱
        # self.client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
        self.client = OpenAI(
            api_key=os.getenv("ZHIPU_API_KEY"),
            base_url="https://open.bigmodel.cn/api/paas/v4"
        )
        self.index = Index(url=url, token=token)

    def get_embeddings(
        self, documents: List[str], model: str = "text-embedding-ada-002"
    ) -> List[List[float]]:
        """Given a list of documents, generates and returns a list of embeddings"""
        documents = [document.replace("\n", " ") for document in documents]
        # 修改为使用智谱
        # embeddings = self.client.embeddings.create(
        #     input = documents,
        #     model=model
        # )
        embeddings = self.client.embeddings.create(
            model="embedding-3",  # 智谱的 embedding 模型名
            input=documents,
            encoding_format="base64",
            dimensions=512  # ✅ 关键修改：显式指定维度为512
        )
        return [data.embedding for data in embeddings.data]

    def add(
        self,
        ids: List[str],
        documents: List[str],
        metadata: List[dict] = None
    ) -> None:
        """Adds a list of documents to the Upstash Vector Store"""
        embeddings = self.get_embeddings(documents)
        
        # ✅ 关键修改：构建 vectors 列表，动态处理 metadata
        vectors_to_upsert = []
        for i in range(len(documents)):
            # 如果调用方传入了 metadata，就用传入的；如果没传，默认只存 text
            vec_meta = metadata[i] if metadata else {"text": documents[i]}
            vectors_to_upsert.append(
                (ids[i], embeddings[i], vec_meta)
            )

        self.index.upsert(
            vectors=vectors_to_upsert
        )
