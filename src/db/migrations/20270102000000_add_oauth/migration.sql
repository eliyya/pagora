ALTER TABLE "agent_tokens" ADD COLUMN "oauth_client_id" TEXT;

CREATE TABLE "oauth_codes" (
    "code_hash" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "redirect_uri" TEXT NOT NULL,
    "code_challenge" TEXT NOT NULL,
    "scopes" TEXT[],
    "expires_at" TIMESTAMP(3) NOT NULL,
    "agent_token_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_codes_pkey" PRIMARY KEY ("code_hash")
);

CREATE TABLE "oauth_refresh_tokens" (
    "token_hash" TEXT NOT NULL,
    "agent_token_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "rotated_at" TIMESTAMP(3),
    "can_retry" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_refresh_tokens_pkey" PRIMARY KEY ("token_hash")
);

CREATE INDEX "oauth_codes_user_id_idx" ON "oauth_codes"("user_id");
CREATE INDEX "oauth_codes_agent_token_id_idx" ON "oauth_codes"("agent_token_id");
CREATE INDEX "oauth_refresh_tokens_agent_token_id_idx"
ON "oauth_refresh_tokens"("agent_token_id");

ALTER TABLE "oauth_codes"
ADD CONSTRAINT "oauth_codes_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "oauth_codes"
ADD CONSTRAINT "oauth_codes_agent_token_id_fkey"
FOREIGN KEY ("agent_token_id") REFERENCES "agent_tokens"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "oauth_refresh_tokens"
ADD CONSTRAINT "oauth_refresh_tokens_agent_token_id_fkey"
FOREIGN KEY ("agent_token_id") REFERENCES "agent_tokens"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
