import { readFile } from 'fs/promises';
import { extractText, getDocumentProxy, getMeta } from 'unpdf';

export interface ParsedDocument {
  text: string;
  pages: string[];
  metadata: {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string;
    creator?: string;
    producer?: string;
    creationDate?: Date;
    modificationDate?: Date;
  };
  pageCount: number;
}

export async function parsePdf(filePath: string): Promise<ParsedDocument> {
  const dataBuffer = await readFile(filePath);
  
  const pdf = await getDocumentProxy(new Uint8Array(dataBuffer));
  
  const { totalPages, text: pages } = await extractText(pdf, { mergePages: false });
  
  const meta = await getMeta(pdf, { parseDates: true });
  const info = meta.info || {};
  
  const fullText = pages.join('\n\n---PAGE BREAK---\n\n');
  
  return {
    text: fullText,
    pages,
    metadata: {
      title: info.Title,
      author: info.Author,
      subject: info.Subject,
      keywords: info.Keywords,
      creator: info.Creator,
      producer: info.Producer,
      creationDate: info.CreationDate,
      modificationDate: info.ModDate,
    },
    pageCount: totalPages,
  };
}
