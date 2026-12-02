CREATE TABLE notifications
(
    id           VARCHAR(64) PRIMARY KEY,
    recipient_id VARCHAR(64) NOT NULL,
    actor_id     VARCHAR(64),
    type         VARCHAR(24) NOT NULL,
    work_id      VARCHAR(64),
    comment_id   VARCHAR(64),
    report_id    VARCHAR(64),
    event_key    CHAR(64)    NOT NULL UNIQUE,
    created_at   BIGINT      NOT NULL,
    read_at      BIGINT,
    FOREIGN KEY (recipient_id) REFERENCES users(id),
    FOREIGN KEY (actor_id) REFERENCES users(id),
    CHECK (type IN ('LIKE','BOOKMARK','COMMENT','REPLY','REPORT_RESOLVED','REPORT_DISMISSED'))
);
CREATE INDEX idx_notification_page ON notifications(recipient_id,created_at,id);
CREATE INDEX idx_notification_unread ON notifications(recipient_id,read_at);
