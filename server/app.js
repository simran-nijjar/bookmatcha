require('dotenv').config();
const express = require('express');
const app = express();
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { apiLimiter, pageLimiter, writeLimiter } = require('./middleware/rateLimits');
const { logRequests, blockBanned, checkOrigin, handleNotFound, handleErrors } = require('./middleware/security');

const corsOptions = {
    origin: process.env.FRONT_END_URL,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  };

if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));
}

app.use(helmet());

// Health check route for Render
app.get('/', (req, res) => {
  res.send('Server is alive');
});

app.use(logRequests);
app.use(cors(corsOptions));
app.use(blockBanned);
app.use('/api/pages', pageLimiter, require('./routes/pageRoutes'));
app.use('/api', apiLimiter);
app.use(checkOrigin);
app.use(['/api/reviews', '/api/shelves', '/api/user-books', '/api/reading-sessions', '/api/friends', '/api/blocks', '/api/invites', '/api/imports', '/api/recommendations'], writeLimiter);
app.use(express.json({ limit: '20kb' }));
app.use(cookieParser());

app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/google-books', require('./routes/googleBooksRoutes'));
app.use('/api/shelves', require('./routes/shelfRoutes'));
app.use('/api/user-books', require('./routes/userBookRoutes'));
app.use('/api/reading-sessions', require('./routes/readingSessionRoutes'));
app.use('/api/recommendations', require('./routes/recommendationRoutes'));
app.use('/api/friends', require('./routes/friendRoutes'));
app.use('/api/blocks', require('./routes/blockRoutes'));
app.use('/api/invites', require('./routes/inviteRoutes'));
app.use('/api/imports', require('./routes/importRoutes'));
app.use('/api/readers', require('./routes/readerRoutes'));

app.use(handleNotFound);
app.use(handleErrors);

module.exports = app;
