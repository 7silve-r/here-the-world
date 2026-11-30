ALTER TABLE comments ADD COLUMN root_id VARCHAR(64) NULL;
ALTER TABLE comments ADD COLUMN reply_to_id VARCHAR(64) NULL;
ALTER TABLE comments ADD CONSTRAINT fk_comment_root
    FOREIGN KEY (root_id) REFERENCES comments(id) ON DELETE CASCADE;
ALTER TABLE comments ADD CONSTRAINT fk_comment_reply_to
    FOREIGN KEY (reply_to_id) REFERENCES comments(id) ON DELETE SET NULL;
CREATE INDEX idx_comment_thread_page ON comments(work_id,root_id,created_at,id);
