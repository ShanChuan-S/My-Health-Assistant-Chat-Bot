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
            self,
            documents: List[str],
            model: str = "text-embedding-ada-002"
    ) -> List[List[float]]:
        """
        Given a list of documents, generates and returns a list of embeddings
        """
        documents = [document.replace("\n", " ") for document in documents]
        # 修改为使用智谱
        # embeddings = self.client.embeddings.create(
        #     input = documents,
        #     model=model
        # )
        embeddings = self.client.embeddings.create(
            model="embedding-3",          # 智谱的 embedding 模型名
            input=documents,
            dimensions=1536,              # 维度
            encoding_format="base64"
        )

        return [data.embedding for data in embeddings.data]

    def add(
            self,
            ids: List[str],
            documents: List[str],
            link: str
    ) -> None:
        """
        Adds a list of documents to the Upstash Vector Store
        """
        embeddings = self.get_embeddings(documents)
        self.index.upsert(
            vectors=[
                (
                    id,
                    embedding,
                    {
                        "text": document,
                        "url": link
                    }
                )
                for id, embedding, document
                in zip(ids, embeddings, documents)
            ]
        )