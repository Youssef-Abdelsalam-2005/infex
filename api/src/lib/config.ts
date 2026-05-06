import { config } from 'dotenv';

config();

export const env = {
  PORT: parseInt(process.env.API_PORT || '4000'),
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@postgres:5432/infex',
  REDIS_URL: process.env.REDIS_URL || 'redis://redis:6379',
  QDRANT_URL: process.env.QDRANT_URL || 'http://qdrant:6333',
  OLLAMA_URL: process.env.OLLAMA_URL || 'http://ollama:11434',
  EMBEDDING_PROVIDER: process.env.EMBEDDING_PROVIDER || 'ollama',
  OLLAMA_MODEL: process.env.OLLAMA_MODEL || 'nomic-embed-text',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  OPENROUTER_MODEL: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.1-8b-instruct',
  ENABLE_RERANKING: process.env.ENABLE_RERANKING === 'true',
};
