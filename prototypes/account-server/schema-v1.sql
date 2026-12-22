CREATE TABLE profile(
 id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, salt TEXT NOT NULL,
 display_name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, avatar TEXT NOT NULL,
 level INTEGER NOT NULL CHECK(level>=1), hidden INTEGER NOT NULL CHECK(hidden IN(0,1)), rating INTEGER NOT NULL
) STRICT;
CREATE TABLE owned(
 owner TEXT NOT NULL REFERENCES profile(id), sku TEXT NOT NULL, PRIMARY KEY(owner,sku)
) STRICT;
CREATE TABLE match_result(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES profile(id), score_for INTEGER NOT NULL, score_against INTEGER NOT NULL
) STRICT;
PRAGMA user_version=1;