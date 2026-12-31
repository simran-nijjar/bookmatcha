-- create_db.sql
-- Bookmatcha Database

CREATE DATABASE IF NOT EXISTS Bookmatcha;
USE Bookmatcha;

-- --------------------------------------------------------
-- Table: books
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS books (
    book_id VARCHAR(50) NOT NULL,
    name VARCHAR(255) DEFAULT NULL,
    author VARCHAR(255) DEFAULT NULL,
    image_link TEXT DEFAULT NULL,
    genre VARCHAR(100) DEFAULT NULL,
    sub_genre VARCHAR(100) DEFAULT NULL,
    average_rating DECIMAL(2,1) DEFAULT NULL,
    isbn VARCHAR(20) DEFAULT NULL,
    PRIMARY KEY (book_id),
    UNIQUE KEY BookID (book_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: users
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id INT(11) NOT NULL AUTO_INCREMENT,
    user_name VARCHAR(20) NOT NULL UNIQUE,
    first_name VARCHAR(1024) DEFAULT NULL,
    last_name VARCHAR(1024) DEFAULT NULL,
    email VARCHAR(1024) DEFAULT NULL,
    email_index CHAR(64) DEFAULT NULL,
    data_key VARCHAR(255) DEFAULT NULL,
    password VARCHAR(255) DEFAULT NULL,
    profile_pic TEXT DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT NULL,
    reset_token VARCHAR(64) DEFAULT NULL,
    reset_token_expiry DATETIME DEFAULT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    verification_token VARCHAR(64) DEFAULT NULL,
    verification_token_expiry DATETIME DEFAULT NULL,
    PRIMARY KEY (user_id),
    UNIQUE KEY unique_email_index (email_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: sessions
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
    session_id CHAR(36) NOT NULL,
    user_id INT(11) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    PRIMARY KEY (session_id),
    KEY idx_sessions_expires (expires_at),
    CONSTRAINT fk_sessions_owner FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: two_factor_codes
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS two_factor_codes (
    user_id INT(11) NOT NULL,
    purpose ENUM('login', 'settings') NOT NULL,
    code_hash CHAR(64) DEFAULT NULL,
    expires_at DATETIME(3) DEFAULT NULL,
    sent_at DATETIME(3) DEFAULT NULL,
    attempts INT NOT NULL DEFAULT 0,
    send_count INT NOT NULL DEFAULT 0,
    window_started_at DATETIME(3) DEFAULT NULL,
    PRIMARY KEY (user_id, purpose),
    CONSTRAINT fk_two_factor_codes_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: reviews
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
    BookReviewID INT(11) NOT NULL AUTO_INCREMENT,
    book_id VARCHAR(50) NOT NULL,
    user_id INT(11) DEFAULT NULL,
    written_review TEXT DEFAULT NULL,
    rating DECIMAL(2,1) DEFAULT NULL,
    likes INT(11) DEFAULT 0,
    dislikes INT(11) DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT NULL,
    spoiler_flag TINYINT(1) DEFAULT 0,
    is_imported BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (BookReviewID),
    UNIQUE KEY UniqueReview (book_id, user_id),
    KEY fk_reviews_user (user_id),
    CONSTRAINT fk_reviews_book FOREIGN KEY (book_id) REFERENCES books (book_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: reading_sessions
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS reading_sessions (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    book_id VARCHAR(50) NOT NULL,
    user_id INT NOT NULL,
    media_type ENUM('print', 'ebook', 'audiobook') DEFAULT NULL,
    start_date DATE DEFAULT NULL,
    finished_date DATE DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_sessions_book 
        FOREIGN KEY (book_id) REFERENCES books(book_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_sessions_user 
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: shelves
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS shelves (
    shelf_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(100) NOT NULL,
    shelf_type ENUM('system', 'custom') DEFAULT 'system',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY unique_user_slug (user_id, slug),

    CONSTRAINT fk_shelves_user
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------
-- Table: user_books
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    book_id VARCHAR(50) NOT NULL,
    shelf_id INT DEFAULT NULL,
    media_type ENUM('print', 'ebook', 'audiobook') DEFAULT NULL,
    start_date DATE DEFAULT NULL,
    finished_date DATE DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT NULL,
    is_imported BOOLEAN NOT NULL DEFAULT FALSE,

    UNIQUE KEY unique_user_book (user_id, book_id),

    CONSTRAINT fk_user_books_user 
        FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_books_book 
        FOREIGN KEY (book_id) REFERENCES books(book_id)
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT fk_user_books_shelf
        FOREIGN KEY (shelf_id) REFERENCES shelves(shelf_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS friendships (
    user_low_id INT(11) NOT NULL,
    user_high_id INT(11) NOT NULL,
    requested_by INT(11) NOT NULL,
    status ENUM('pending', 'accepted') NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    accepted_at DATETIME DEFAULT NULL,
    unseen_by INT(11) DEFAULT NULL,
    PRIMARY KEY (user_low_id, user_high_id),
    KEY idx_friendships_high (user_high_id),
    CONSTRAINT fk_friendships_low FOREIGN KEY (user_low_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_friendships_high FOREIGN KEY (user_high_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS user_blocks (
    blocker_id INT(11) NOT NULL,
    blocked_id INT(11) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id),
    KEY idx_user_blocks_blocked (blocked_id),
    CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS invites (
    user_id INT(11) NOT NULL,
    code VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    UNIQUE KEY unique_invite_code (code),
    CONSTRAINT fk_invites_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS pending_invites (
    user_id INT(11) NOT NULL,
    code VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_pending_invites_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS profile_pictures (
    user_id INT(11) NOT NULL,
    picture_id CHAR(16) NOT NULL,
    image MEDIUMTEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_profile_pictures_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS hidden_recommendations (
    user_id INT(11) NOT NULL,
    book_id VARCHAR(50) NOT NULL,
    reason ENUM('taste', 'author') DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, book_id),
    KEY idx_hidden_recommendations_book (book_id),
    CONSTRAINT fk_hidden_recommendations_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_hidden_recommendations_book FOREIGN KEY (book_id) REFERENCES books (book_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS imports (
    import_id INT(11) NOT NULL AUTO_INCREMENT,
    user_id INT(11) NOT NULL,
    status ENUM('running', 'stopped', 'done') NOT NULL DEFAULT 'running',
    is_seen BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    finished_at DATETIME DEFAULT NULL,
    PRIMARY KEY (import_id),
    KEY idx_imports_user (user_id),
    KEY idx_imports_status (status),
    CONSTRAINT fk_imports_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS import_books (
    id INT(11) NOT NULL AUTO_INCREMENT,
    import_id INT(11) NOT NULL,
    position INT NOT NULL,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(255) NOT NULL,
    isbn VARCHAR(13) DEFAULT NULL,
    shelf VARCHAR(20) NOT NULL,
    rating DECIMAL(2,1) DEFAULT NULL,
    review TEXT DEFAULT NULL,
    finished_date DATE DEFAULT NULL,
    added_date DATE DEFAULT NULL,
    status ENUM('waiting', 'added', 'existing', 'missing') NOT NULL DEFAULT 'waiting',
    book_id VARCHAR(50) DEFAULT NULL,
    was_removed BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id),
    KEY idx_import_books_status (import_id, status, position),
    CONSTRAINT fk_import_books_import FOREIGN KEY (import_id) REFERENCES imports (import_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS import_lookups (
    day DATE NOT NULL,
    lookups INT NOT NULL DEFAULT 0,
    PRIMARY KEY (day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
