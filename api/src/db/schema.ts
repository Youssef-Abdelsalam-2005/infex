import { pgTable, uuid, text, integer, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { user } from './auth-schema';

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  keyPrefix: text('key_prefix').notNull(), // First 8 chars for display (infex_...)
  lastUsedAt: timestamp('last_used_at'),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  userIdIdx: index('api_keys_user_id_idx').on(table.userId),
  keyHashIdx: index('api_keys_key_hash_idx').on(table.keyHash),
}));

export const collections = pgTable('collections', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description'),
  metadata: jsonb('metadata').default('{}'),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const documents = pgTable('documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size'),
  fileHash: text('file_hash'),
  collectionId: uuid('collection_id').references(() => collections.id),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  metadata: jsonb('metadata').default('{}'),
  status: text('status').default('pending'), // pending, processing, completed, failed
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (table) => {
  return {
    collectionIdx: index('idx_documents_collection').on(table.collectionId),
    userIdx: index('idx_documents_user').on(table.userId),
    metadataIdx: index('idx_documents_metadata').on(table.metadata),
  };
});

export const chunks = pgTable('chunks', {
  id: uuid('id').defaultRandom().primaryKey(),
  documentId: uuid('document_id').references(() => documents.id, { onDelete: 'cascade' }),
  chunkIndex: integer('chunk_index').notNull(),
  content: text('content').notNull(),
  contentType: text('content_type').default('text').notNull(), // 'text' | 'table' | 'image_description'
  pageNumber: integer('page_number'),
  startChar: integer('start_char'),
  endChar: integer('end_char'),
  metadata: jsonb('metadata').default('{}'),
  createdAt: timestamp('created_at').defaultNow(),
}, (table) => {
  return {
    documentIdx: index('idx_chunks_document').on(table.documentId),
  };
});

export const generatedQuestions = pgTable('generated_questions', {
  id: uuid('id').defaultRandom().primaryKey(),
  chunkId: uuid('chunk_id').references(() => chunks.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  qdrantPointId: uuid('qdrant_point_id').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
}, (table) => {
  return {
    chunkIdx: index('idx_questions_chunk').on(table.chunkId),
  };
});
