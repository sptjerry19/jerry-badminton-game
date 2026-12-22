CREATE TABLE session(
 digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES profile(id), expires INTEGER NOT NULL
) STRICT;
CREATE TABLE lesson(
 owner TEXT NOT NULL REFERENCES profile(id), number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 12),
 stars INTEGER NOT NULL CHECK(stars BETWEEN 0 AND 3), PRIMARY KEY(owner,number)
) STRICT;
CREATE TABLE guest_claim(
 digest TEXT PRIMARY KEY, lesson INTEGER NOT NULL CHECK(lesson BETWEEN 1 AND 12),
 stars INTEGER NOT NULL CHECK(stars BETWEEN 0 AND 3), sku TEXT NOT NULL
) STRICT;
CREATE TABLE merge_receipt(
 guest_digest TEXT PRIMARY KEY REFERENCES guest_claim(digest), owner TEXT NOT NULL REFERENCES profile(id),
 request_key TEXT NOT NULL, UNIQUE(owner,request_key)
) STRICT;
PRAGMA user_version=2;