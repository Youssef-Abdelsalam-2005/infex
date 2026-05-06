import OpenAI from 'openai';
import { env } from '../../../lib/config';

let client: OpenAI;

function getClient() {
  if (!client) {
    if (!env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not set");
    }
    client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
    });
  }
  return client;
}

export async function embedWithOpenAI(texts: string[]): Promise<number[][]> {
  const openai = getClient();
  
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small", // Or configurable
    input: texts,
  });

  return response.data.map(item => item.embedding);
}

