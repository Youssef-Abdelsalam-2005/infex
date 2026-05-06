import { env } from '../../../lib/config';

interface OllamaEmbeddingResponse {
  embedding: number[];
}

export async function embedWithOllama(texts: string[]): Promise<number[][]> {
  const embeddings: number[][] = [];
  
  // Ollama currently supports one embedding at a time in some versions, 
  // but let's check the API. The standard /api/embeddings endpoint is single text.
  // We'll loop for now.
  
  for (const text of texts) {
    try {
      const response = await fetch(`${env.OLLAMA_URL}/api/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: env.OLLAMA_MODEL,
          prompt: text,
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      const data = await response.json() as OllamaEmbeddingResponse;
      embeddings.push(data.embedding);
    } catch (error) {
      console.error('Error getting embedding from Ollama:', error);
      throw error;
    }
  }
  
  return embeddings;
}
