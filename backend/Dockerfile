FROM python:3.12-slim

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY datasets ./datasets
COPY backend ./backend

WORKDIR /app/backend

ENV ENVIRONMENT=production
ENV PORT=8000
ENV DATASETS_DIR=/app/datasets

EXPOSE 8000

CMD ["sh", "-c", "python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
