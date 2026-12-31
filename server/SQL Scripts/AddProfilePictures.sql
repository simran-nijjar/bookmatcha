USE Bookmatcha;

CREATE TABLE IF NOT EXISTS profile_pictures (
    user_id INT(11) NOT NULL,
    picture_id CHAR(16) NOT NULL,
    image MEDIUMTEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_profile_pictures_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
