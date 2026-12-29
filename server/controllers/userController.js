const bcrypt = require("bcryptjs");
const connection = require('../config/db');
const { generateAccessToken, generateRefreshToken } = require('../utils/generateToken');
const crypto = require('crypto');
const sendEmail = require('../utils/sendEmail');
const { hashToken } = require('../utils/hashToken');
const { isValidPassword } = require('../utils/validation');
const { createSession, isSessionActive, deleteSession, deleteUserSessions, getSessionId } = require('../utils/sessions');
const { containsProfanity } = require('../utils/contentFilter');
const { createSystemShelves } = require('./shelfController');
const saltRounds = 12;
const REGISTER_SUCCESS_MESSAGE = "Registration successful. Please check your email to verify your account.";

// Register user
exports.register = (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password || [username, email, password].some(value => typeof value !== 'string')) {
        return res.status(400).json({ message: "All fields are required" });
    }

    const usernameRegex = /^[a-z0-9._]{3,20}$/;
    if (!usernameRegex.test(username)) {
        return res.status(400).json({ message: "Invalid username format" });
    }

    if (username.includes('@')) {
        return res.status(400).json({ message: "Username cannot be an email address" });
    }

    const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,63}$/i;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ message: "Invalid email format" });
    }

    if (!isValidPassword(password)) {
        return res.status(400).json({ message: "Password does not meet requirements" });
    }

    const checkUsernameQuery = 'SELECT * FROM users WHERE user_name = ?';
    connection.query(checkUsernameQuery, [username], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error checking username" });
        }

        if (result.length > 0) {
            return res.status(409).json({ message: "Username is not available to use" });
        }

        if (containsProfanity(username)) {
            return res.status(400).json({ message: "Username contains inappropriate language"});
        }

        // If username is available, check email
        const checkEmailQuery = 'SELECT * FROM users WHERE email = ?';
        connection.query(checkEmailQuery, [email], async (err, result) => {
            if (err) {
                return res.status(500).json({ message: "Error checking email" });
            }

            // If both are available, hash password and insert user
            const hashedPassword = await bcrypt.hash(password, saltRounds);

            if (result.length > 0) {
                const existingUser = result[0];

                if (!existingUser.is_verified && new Date(existingUser.verification_token_expiry) < new Date()) {
                    try {
                        await connection.promise().query('DELETE FROM users WHERE user_id = ?', [existingUser.user_id]);
                    } catch (error) {
                        return res.status(500).json({ message: "Error clearing expired account" });
                    }
                } else {
                    const existingAccountContent = `
                        <h2>You already have a Bookmatcha account</h2>
                        <p>Someone tried to sign up for Bookmatcha with this email address, but it already has an account.</p>
                        <p>If this was you, <a href="${process.env.FRONT_END_URL}/login">log in</a> or <a href="${process.env.FRONT_END_URL}/forgot-password">reset your password</a>.</p>
                        <p>If this was not you, you can ignore this email. Your account has not been changed.</p>
                    `;

                    try {
                        await sendEmail({ to: existingUser.email, subject: 'You already have a Bookmatcha account', html: existingAccountContent });
                        return res.status(201).json({ message: REGISTER_SUCCESS_MESSAGE });
                    } catch (error) {
                        return res.status(500).json({ message: "Failed to send verification email" });
                    }
                }
            }

            const insertQuery = 'INSERT INTO users (user_name, email, password) VALUES (?, ?, ?)';
            connection.query(insertQuery, [username, email, hashedPassword], async (err, insertResult) => {
                if (err) {
                    return res.status(500).json({ message: "Failed to register user" });
                }

                const userId = insertResult.insertId;

                createSystemShelves(userId, (err) => {
                    if (err) {
                        // Do nothing
                    }  
                });

                const verificationToken = crypto.randomBytes(32).toString('hex');
                const tokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

                const saveTokenQuery = 'UPDATE users SET verification_token = ?, verification_token_expiry = ? WHERE user_id = ?';
                connection.query(saveTokenQuery, [hashToken(verificationToken), tokenExpiry, userId], async (err) => {
                    if (err) {
                        return res.status(500).json({ message: "Error saving verification token" });
                    }

                    const verifyUrl = `${process.env.FRONT_END_URL}/verify-email?token=${verificationToken}`;
                    const emailContent = `
                        <h2>Welcome to Bookmatcha!</h2>
                        <p>Hi ${username},</p>
                        <p>Thanks for signing up. Please verify your email address by clicking the button below:</p>
                        <p style="text-align:center;">
                            <a href="${verifyUrl}" style="
                                background-color: #44624a;
                                color: white;
                                padding: 10px 20px;
                                text-decoration: none;
                                border-radius: 5px;
                                font-weight: bold;
                            ">Verify Email</a>
                        </p>
                        <p>This link will expire in 24 hours.</p>
                        <p>If you did not create an account, please ignore this email.</p>
                    `;

                    try {
                        await sendEmail({ to: email, subject: 'Verify your Bookmatcha email', html: emailContent });
                        return res.status(201).json({ message: REGISTER_SUCCESS_MESSAGE });
                    } catch (error) {
                        return res.status(500).json({ message: "Failed to send verification email" });
                    }
                });
            });
        });
    });
};

// Verify email
exports.verifyEmail = (req, res) => {
    const { token } = req.body;

    if (!token || typeof token !== 'string') {
        return res.status(400).json({ message: "Token is required" });
    }

    const query = 'SELECT * FROM users WHERE verification_token = ? AND verification_token_expiry > ?';
    connection.query(query, [hashToken(token), new Date()], (err, results) => {
        if (err) {
            return res.status(500).json({ message: "Database error" });
        }

        if (results.length === 0) {
            return res.status(400).json({ message: "Invalid or expired verification link" });
        }

        const updateQuery = 'UPDATE users SET is_verified = TRUE, verification_token = NULL, verification_token_expiry = NULL WHERE user_id = ?';
        connection.query(updateQuery, [results[0].user_id], (err) => {
            if (err) {
                return res.status(500).json({ message: "Error verifying email" });
            }

            return res.status(200).json({ message: "Email verified successfully. You can now log in." });
        });
    });
};

// Resend verification email
exports.resendVerification = (req, res) => {
    const { email } = req.body;

    if (!email || typeof email !== 'string') {
        return res.status(400).json({ message: "email is required" });
    }

    const query = 'SELECT * FROM users WHERE email = ?';
    connection.query(query, [email], async (err, results) => {
        if (err) return res.status(500).json({ message: "Database error" });

        if (results.length === 0 || results[0].is_verified) {
            return res.status(200).end();
        }

        const user = results[0];
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const tokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const updateQuery = 'UPDATE users SET verification_token = ?, verification_token_expiry = ? WHERE user_id = ?';
        connection.query(updateQuery, [hashToken(verificationToken), tokenExpiry, user.user_id], async (err) => {
            if (err) return res.status(500).json({ message: "Error updating token" });

            const verifyUrl = `${process.env.FRONT_END_URL}/verify-email?token=${verificationToken}`;
            const emailContent = `
                <h2>Verify your Bookmatcha email</h2>
                <p>Click the button below to verify your email address:</p>
                <p style="text-align:center;">
                    <a href="${verifyUrl}" style="
                        background-color: #44624a;
                        color: white;
                        padding: 10px 20px;
                        text-decoration: none;
                        border-radius: 5px;
                        font-weight: bold;
                    ">Verify Email</a>
                </p>
                <p>This link will expire in 24 hours.</p>
            `;

            try {
                await sendEmail({ to: user.email, subject: 'Verify your Bookmatcha email', html: emailContent });
            } catch (e) {}

            return res.status(200).end();
        });
    });
};

// User login
exports.login = async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ message: "username and password are required" });
        }

        const isEmail = username.includes('@');

        const query = isEmail ?
        'SELECT * FROM users WHERE email = ?':
        'SELECT * FROM users WHERE user_name = ?';

        connection.query(query, [username], async (err, results) => {
            if (err) {
                return res.status(500).json({ message: "Error checking for user" });
            }

            if (results.length === 0) {
                return res.status(401).json({ message: "Invalid credentials" });
            }

            const user = results[0];
            const isMatch = await bcrypt.compare(password, user.password);

            if (!isMatch) {
                return res.status(401).json({ message: "Invalid credentials" });
            }

            if (!user.is_verified) {
                return res.status(403).json({ message: "Please verify your email before logging in." });
            }

            createSession(user.user_id, (err, sessionId) => {
                if (err) {
                    return res.status(500).json({ message: "Error creating session" });
                }

                const accessToken = generateAccessToken({ userId: user.user_id });
                const refreshToken = generateRefreshToken({ userId: user.user_id, sessionId });

                const isProduction = process.env.NODE_ENV === 'production';

                res.cookie('token', accessToken, {
                    httpOnly: true,
                    secure: isProduction,
                    sameSite: isProduction ? 'Strict' : 'Lax',
                    maxAge: 3600000
                });

                res.cookie('refreshToken', refreshToken, {
                    httpOnly: true,
                    secure: isProduction,
                    sameSite: isProduction ? 'Strict' : 'Lax',
                    maxAge: 7 * 24 * 60 * 60 * 1000
                });

                return res.status(200).json({ message: "Logged in successfully" });
            });
        });
    } catch (error) {
        return res.status(500).json({ message: "Server error" });
    }
};

// Refresh token endpoint
exports.refreshToken = (req, res) => {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
        return res.status(401).json({ message: "No refresh token provided" });
    }

    const jwt = require('jsonwebtoken');
    jwt.verify(refreshToken, process.env.REFRESH_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ message: "Invalid refresh token" });
        }

        isSessionActive(user.sessionId, user.userId, (err, isActive) => {
            if (err) {
                return res.status(500).json({ message: "Error checking session" });
            }

            if (!isActive) {
                return res.status(403).json({ message: "Session has ended" });
            }

            const isProduction = process.env.NODE_ENV === 'production';

            const newAccessToken = generateAccessToken({ userId: user.userId });
            res.cookie('token', newAccessToken, {
                httpOnly: true,
                secure: isProduction,
                sameSite: isProduction ? 'Strict' : 'Lax',
                maxAge: 3600000
            });

            return res.status(200).json({ message: "Token refreshed" });
        });
    });
};

// Validate password
exports.validatePassword = (req, res) => {
    const userId = req.user.userId;
    const { password } = req.body;

    if (!userId) {
        return res.status(400).json({ message: "userId is required" });
    }

    if (!password || typeof password !== 'string') {
        return res.status(400).json({ message: "password is required" });
    }

    const query = 'SELECT * FROM users WHERE user_id = ?';
    connection.query(query, [userId], async (err, results) => {
        if (err) {
            return res.status(500).json({ message: "Error checking for user" });
        }

        if (results.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        const user = results[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({ message: "Current password is not correct" });
        }

        return res.status(200).json({ message: "Password is valid" });
    });
};

// Update password
exports.updatePassword = (req, res) => {
    const userId = req.user.userId;
    const { currentPassword, newPassword } = req.body;

    if (!userId) {
        return res.status(400).json({ message: "userId is required" });
    }

    if (!currentPassword) {
        return res.status(400).json({ message: "Current password is required" });
    }

    if (!newPassword) {
        return res.status(400).json({ message: "New password is required" });
    }

    if (!isValidPassword(newPassword)) {
        return res.status(400).json({ message: "Password does not meet requirements" });
    }

    const selectQuery = 'SELECT password FROM users WHERE user_id = ?';
    connection.query(selectQuery, [userId], (err, results) => {
        if (err) {
            return res.status(500).json({ message: "Error checking for user" });
        }

        if (results.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        bcrypt.compare(currentPassword, results[0].password, (err, isMatch) => {
            if (err || !isMatch) {
                return res.status(400).json({ message: "Current password is not correct" });
            }

            bcrypt.hash(newPassword, saltRounds, (err, hashedPassword) => {
                if (err) {
                    return res.status(500).json({ message: "Error hashing password" });
                }

                deleteUserSessions(userId, getSessionId(req), (err) => {
                    if (err) {
                        return res.status(500).json({ message: "Error ending other sessions" });
                    }

                    const query = 'UPDATE users SET password = ? WHERE user_id = ?';
                    connection.query(query, [hashedPassword, userId], (err, result) => {
                        if (err) {
                            return res.status(500).json({ message: "Error updating password" });
                        }

                        if (result.affectedRows > 0) {
                            return res.status(200).json({ message: "Password updated successfully" });
                        } else {
                            return res.status(404).json({ message: "User not found" });
                        }
                    });
                });
            });
        });
    });
};

// Get user information
exports.getUserInformation = (req, res) => {
    const userId = req.user.userId;

    if (!userId) {
        return res.status(400).json({ message: "userId is required" });
    }

    const query = 'SELECT * FROM users WHERE user_id = ?';
    connection.query(query, [userId], (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error getting user information" });
        }

        if (result.length > 0) {
            const user = result[0];
            const formattedUser = {
                userId: user.user_id,
                username: user.user_name,
                firstName: user.first_name,
                lastName: user.last_name,
                email: user.email,
                profilePic: user.profile_pic,
                createdAt: user.created_at,
                updatedAt: user.updated_at
            };
            return res.status(200).json(formattedUser);
        } else {
            return res.status(404).json({ message: "User not found" });
        }
    });
};

// Update first or last name
exports.updateUserInformation = (req, res) => {
    const userId = req.user.userId;
    const { firstName, lastName, profilePic } = req.body;

    if (!userId) {
        return res.status(400).json({ message: "userId is required" });
    }

    if ([firstName, lastName, profilePic].some(value => value && typeof value !== 'string')) {
        return res.status(400).json({ message: "Fields must be text" });
    }

    const fieldsToUpdate = [];
    const values = [];

    if (firstName) { fieldsToUpdate.push('first_name = ?'); values.push(firstName); }
    if (lastName) { fieldsToUpdate.push('last_name = ?'); values.push(lastName); }
    if (profilePic) { fieldsToUpdate.push('profile_pic = ?'); values.push(profilePic); }

    if (fieldsToUpdate.length === 0) {
        return res.status(400).json({ message: "At least one field to update must be provided" });
    }

    const query = `UPDATE users SET ${fieldsToUpdate.join(', ')}, updated_at = NOW() WHERE user_id = ?`;
    values.push(userId);

    connection.query(query, values, (err, result) => {
        if (err) {
            return res.status(500).json({ message: "Error updating user information" });
        }

        if (result.affectedRows > 0) {
            return res.status(200).json({ message: "User updated successfully" });
        } else {
            return res.status(404).json({ message: "User not found" });
        }
    });
};

// Send request to reset password
exports.requestPasswordReset = (req, res) => {
    const { email } = req.body;

    if (!email || typeof email !== 'string') {
        return res.status(400).json({ message: "email is required" });
    }

    const checkUserQuery = 'SELECT * FROM users WHERE email = ?';
    connection.query(checkUserQuery, [email], (err, results) => {
        if (err) {
            return res.status(500).json({ message: "Error checking user" });
        }

        if (results.length === 0) {
            return res.status(200).end();
        }

        const user = results[0];
        const resetToken = crypto.randomBytes(32).toString('hex');
        const tokenExpiration = new Date(Date.now() + 3600000);

        const updateTokenQuery = 'UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE user_id = ?';
        connection.query(updateTokenQuery, [hashToken(resetToken), tokenExpiration, user.user_id], async (err) => {
            if (err) {
                return;
            }

            const resetUrl = `${process.env.FRONT_END_URL}/reset-password?token=${resetToken}`;
            const emailContent = `
                <h2>Bookmatcha Password Reset Request</h2>
                <p>Hello,</p>
                <p>We received a request to reset the password for your Bookmatcha account. Click the button below to reset your password:</p>
                <p style="text-align:center;">
                    <a href="${resetUrl}" style="
                        background-color: #44624a;
                        color: white;
                        padding: 10px 20px;
                        text-decoration: none;
                        border-radius: 5px;
                        font-weight: bold;
                    ">Reset Password</a>
                </p>
                <p>This link will expire in 1 hour.</p>
                <p>If you did not request a password reset, please ignore this email.</p>
                <p>Do not reply to this email. This email is not monitored.</p>
            `;

            try {
                await sendEmail({ to: user.email, subject: 'Bookmatcha Password Reset', html: emailContent });
                return res.status(200).end();
            } catch (error) {
                return res.status(500).json({ message: "Error sending reset email" });
            }
        });
    });
};

// Reset password
exports.resetPassword = (req, res) => {
    const { token, newPassword } = req.body;

    if (!token || !newPassword || typeof token !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ message: "token and new password are required" });
    }

    if (!isValidPassword(newPassword)) {
        return res.status(400).json({ message: "Password does not meet requirements" });
    }

    const query = 'SELECT * FROM users WHERE reset_token = ? AND reset_token_expiry > ?';
    connection.query(query, [hashToken(token), new Date()], async (err, results) => {
        if (err) {
            return res.status(500).json({ message: "Database error" });
        }

        if (results.length === 0) {
            return res.status(400).json({ message: "Invalid or expired token" });
        }

        const user = results[0];
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds);

        deleteUserSessions(user.user_id, null, (err) => {
            if (err) {
                return res.status(500).json({ message: "Failed to reset password" });
            }

            const updateQuery = 'UPDATE users SET password = ?, reset_token = NULL, reset_token_expiry = NULL WHERE email = ?';
            connection.query(updateQuery, [hashedPassword, user.email], (err) => {
                if (err) {
                    return res.status(500).json({ message: "Failed to reset password" });
                }

                return res.status(200).json({ message: "Password has been reset successfully" });
            });
        });
    });
};

// Logout
exports.logout = (req, res) => {
    res.clearCookie('token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'Strict',
    });

    res.clearCookie('refreshToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'Strict',
    });

    const sessionId = getSessionId(req);

    if (!sessionId) {
        return res.status(200).json({ message: "Logged out successfully" });
    }

    deleteSession(sessionId, (err) => {
        if (err) {
            return res.status(500).json({ message: "Error ending session" });
        }

        return res.status(200).json({ message: "Logged out successfully" });
    });
};