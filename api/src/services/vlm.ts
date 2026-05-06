const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const VLM_MODEL = process.env.VLM_MODEL || 'google/gemini-2.0-flash-001';

export async function describePageImage(
  imageBase64: string,
  pageNumber: number
): Promise<string> {
  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: VLM_MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are a document analysis assistant. Describe the visual content on this document page in detail. Include descriptions of any charts, diagrams, images, tables, or other visual elements. Focus on the information conveyed, not the visual styling. Be thorough but concise.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Describe all visual content on page ${pageNumber} of this document. Include any charts, diagrams, tables, images, or other non-text elements. What information do they convey?`,
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/png;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`VLM request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}
