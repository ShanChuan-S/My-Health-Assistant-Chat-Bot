FROM python:3.8-slim

# 安装 lxml 编译所需的系统依赖
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        gcc \
        libxml2-dev \
        libxslt1-dev \
        zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

COPY . /app
WORKDIR /app

RUN pip install -r requirements.txt -i https://mirrors.aliyun.com/pypi/simple/

#WORKDIR /app/health_scraper/spiders

CMD ["scrapy", "crawl", "collect_links.py"]