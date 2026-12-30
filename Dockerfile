FROM node:22-alpine AS web
WORKDIR /w
COPY apps/web/ .
RUN npm install && npm run build
FROM python:3.12-slim
WORKDIR /app
COPY apps/api/ .
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=web /w/dist static
CMD ["sh","-c","uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
