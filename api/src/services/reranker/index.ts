import { env } from '../../lib/config';

export interface RerankCandidate {
  chunkId: string;
  content: string;
  question: string;
  score: number;
  metadata?: Record<string, any>;
}

/**
 * Re-rank search results using Ollama to better match query intent.
 * This improves accuracy by scoring chunks based on semantic relevance to the query.
 */
export async function rerank(
  query: string,
  candidates: RerankCandidate[],
  topK: number
): Promise<RerankCandidate[]> {
  if (candidates.length === 0) {
    return [];
  }

  // If we have fewer candidates than topK, return all
  if (candidates.length <= topK) {
    return candidates;
  }

  try {
    // Create a prompt that scores each candidate
    const prompt = `You are a search relevance scorer. Given a query and a list of text chunks, score each chunk from 0.0 to 1.0 based on how well it answers the query.

Query: "${query}"

Chunks to score:
${candidates.map((c, i) => `${i + 1}. ${c.content.substring(0, 500)}`).join('\n\n')}

Return ONLY a JSON array of scores (numbers between 0.0 and 1.0), one for each chunk, in the same order.
Example: [0.9, 0.3, 0.7, 0.1]`;

    // Use a small, fast model for re-ranking (llama3.2 is good, or use whatever is available)
    const rerankModel = process.env.RERANK_MODEL || 'llama3.2';
    
    const response = await fetch(`${env.OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: rerankModel,
        prompt,
        stream: false,
        options: {
          temperature: 0.1, // Low temperature for consistent scoring
          num_predict: 200, // Limit response length
        },
      }),
    });

    if (!response.ok) {
      console.error(`Ollama re-ranking error: ${response.statusText}`);
      // Fallback: return original order
      return candidates.slice(0, topK);
    }

    interface OllamaResponse {
      response?: string;
    }

    const data = await response.json() as OllamaResponse;
    const responseText = data.response || '';

    // Try to extract JSON array from response
    let scores: number[] = [];
    try {
      // Look for JSON array in the response
      const jsonMatch = responseText.match(/\[[\d\s.,]+\]/);
      if (jsonMatch) {
        scores = JSON.parse(jsonMatch[0]);
      } else {
        // Try parsing the whole response
        scores = JSON.parse(responseText);
      }
    } catch (e) {
      console.error('Failed to parse re-ranking scores:', responseText);
      // Fallback: return original order
      return candidates.slice(0, topK);
    }

    // Ensure we have the right number of scores
    if (scores.length !== candidates.length) {
      console.warn(`Score count mismatch: expected ${candidates.length}, got ${scores.length}`);
      // Fallback: return original order
      return candidates.slice(0, topK);
    }

    // Combine scores with candidates and sort
    const scored = candidates.map((candidate, idx) => ({
      ...candidate,
      rerankScore: scores[idx] || 0,
    }));

    // Sort by rerank score (descending), then by original score
    scored.sort((a, b) => {
      if (Math.abs(a.rerankScore - b.rerankScore) > 0.01) {
        return b.rerankScore - a.rerankScore;
      }
      return b.score - a.score;
    });

    return scored.slice(0, topK);
  } catch (error) {
    console.error('Error during re-ranking:', error);
    // Fallback: return original order
    return candidates.slice(0, topK);
  }
}

