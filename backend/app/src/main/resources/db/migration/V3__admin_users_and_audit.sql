ALTER TABLE users ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE users ADD CONSTRAINT chk_user_status CHECK (status IN ('ACTIVE', 'BANNED'));
CREATE INDEX idx_admin_user_page ON users(created_at, id);

CREATE TABLE admin_audit_logs
(
    id          VARCHAR(64) PRIMARY KEY,
    actor_id    VARCHAR(64)   NOT NULL,
    action      VARCHAR(32)   NOT NULL,
    target_type VARCHAR(16)   NOT NULL,
    target_id   VARCHAR(64)   NOT NULL,
    reason      VARCHAR(1000) NOT NULL,
    request_id  VARCHAR(100)  NOT NULL,
    created_at  BIGINT        NOT NULL,
    FOREIGN KEY (actor_id) REFERENCES users(id)
);
CREATE INDEX idx_admin_audit_page ON admin_audit_logs(created_at, id);
CREATE INDEX idx_admin_audit_target ON admin_audit_logs(target_type, target_id, created_at, id);
