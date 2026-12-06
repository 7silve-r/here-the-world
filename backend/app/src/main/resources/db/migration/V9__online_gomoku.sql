CREATE TABLE gomoku_rooms
(
    id VARCHAR(64) PRIMARY KEY,
    visibility VARCHAR(8) NOT NULL,
    invite_code VARCHAR(16) UNIQUE,
    black_user_id VARCHAR(64) NOT NULL,
    white_user_id VARCHAR(64),
    status VARCHAR(12) NOT NULL,
    winner_id VARCHAR(64),
    end_reason VARCHAR(16),
    move_count INT NOT NULL DEFAULT 0,
    version BIGINT NOT NULL,
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    deadline_at BIGINT NOT NULL,
    FOREIGN KEY (black_user_id) REFERENCES users(id),
    FOREIGN KEY (white_user_id) REFERENCES users(id),
    FOREIGN KEY (winner_id) REFERENCES users(id),
    CHECK (visibility IN ('PUBLIC','INVITE')),
    CHECK (status IN ('WAITING','PLAYING','FINISHED','CANCELLED')),
    CHECK (white_user_id IS NULL OR black_user_id <> white_user_id),
    CHECK (move_count BETWEEN 0 AND 225)
);
CREATE INDEX idx_gomoku_match ON gomoku_rooms(visibility,status,created_at);
CREATE INDEX idx_gomoku_black ON gomoku_rooms(black_user_id,status,deadline_at);
CREATE INDEX idx_gomoku_white ON gomoku_rooms(white_user_id,status,deadline_at);
CREATE INDEX idx_gomoku_expiry ON gomoku_rooms(status,deadline_at);

CREATE TABLE gomoku_moves
(
    room_id VARCHAR(64) NOT NULL,
    number INT NOT NULL,
    row_index INT NOT NULL,
    column_index INT NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    request_id VARCHAR(36) NOT NULL,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (room_id,number),
    UNIQUE (room_id,row_index,column_index),
    UNIQUE (room_id,request_id),
    FOREIGN KEY (room_id) REFERENCES gomoku_rooms(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id),
    CHECK (row_index BETWEEN 0 AND 14),
    CHECK (column_index BETWEEN 0 AND 14),
    CHECK (number BETWEEN 1 AND 225)
);
