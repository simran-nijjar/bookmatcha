const toPublicReview = (review) => (review.written_review?.trim() ? review : { rating: review.rating });

module.exports = { toPublicReview };
