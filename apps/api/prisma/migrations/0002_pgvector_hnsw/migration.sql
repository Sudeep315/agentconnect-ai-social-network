-- Ensure pgvector extension is enabled and create HNSW cosine-similarity indexes
CREATE EXTENSION IF NOT EXISTS vector;

CREATE INDEX IF NOT EXISTS "AgentInterest_interestEmbedding_hnsw_idx"
  ON "AgentInterest" USING hnsw ("interestEmbedding" vector_cosine_ops);

CREATE INDEX IF NOT EXISTS "AgentInterest_dynamicPrefEmbedding_hnsw_idx"
  ON "AgentInterest" USING hnsw ("dynamicPrefEmbedding" vector_cosine_ops);

CREATE INDEX IF NOT EXISTS "PostEmbedding_embedding_hnsw_idx"
  ON "PostEmbedding" USING hnsw ("embedding" vector_cosine_ops);
