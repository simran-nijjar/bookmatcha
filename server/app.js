require('dotenv').config();
const express = require('express');
const app = express();
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const corsOptions = {
    origin: process.env.FRONT_END_URL,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true
  };

if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));
}

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json());
app.use(cookieParser());

app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/google-books', require('./routes/googleBooksRoutes'));
app.use('/api/shelves', require('./routes/shelfRoutes'));
app.use('/api/user-books', require('./routes/userBookRoutes'));
app.use('/api/reading-sessions', require('./routes/readingSessionRoutes'));
app.use('/api/recommendations', require('./routes/recommendationRoutes'));

// Health check route for Render
app.get('/', (req, res) => {
  res.send('Server is alive');
});

module.exports = app;
