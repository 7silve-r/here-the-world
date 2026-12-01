CREATE TABLE daily_visits
(
    visit_date   DATE     NOT NULL,
    visitor_hash CHAR(64) NOT NULL,
    PRIMARY KEY (visit_date, visitor_hash)
);
