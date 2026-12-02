CREATE TABLE reports
(
    id           VARCHAR(64) PRIMARY KEY,
    reporter_id  VARCHAR(64)   NOT NULL,
    target_type  VARCHAR(16)   NOT NULL,
    target_id    VARCHAR(64)   NOT NULL,
    work_id      VARCHAR(64)   NOT NULL,
    reason       VARCHAR(1000) NOT NULL,
    status       VARCHAR(16)   NOT NULL,
    pending_key  CHAR(64) UNIQUE,
    decision     VARCHAR(16),
    resolution   VARCHAR(1000),
    handled_by   VARCHAR(64),
    created_at   BIGINT        NOT NULL,
    handled_at   BIGINT,
    FOREIGN KEY (reporter_id) REFERENCES users(id),
    FOREIGN KEY (handled_by) REFERENCES users(id),
    CHECK (target_type IN ('WORK','COMMENT')),
    CHECK (status IN ('PENDING','RESOLVED','DISMISSED')),
    CHECK (decision IS NULL OR decision IN ('DELETE','DISMISS','CLOSE'))
);
CREATE INDEX idx_report_owner ON reports(reporter_id,created_at,id);
CREATE INDEX idx_report_status ON reports(status,created_at,id);
CREATE INDEX idx_report_target ON reports(target_type,status,created_at,id);
