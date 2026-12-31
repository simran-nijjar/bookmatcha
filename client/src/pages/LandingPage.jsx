import { Link } from 'react-router';
import { BookCover } from '../components/BookCover';
import { usePageTitle } from '../components/usePageTitle';
import { FEATURED_BOOKS } from '../constants/featuredBooks';
import { getCover } from '../utils/covers';
import { HOME_TITLE } from '../utils/pageInfo';

const COVER_COLUMNS = [FEATURED_BOOKS.slice(0, 2), FEATURED_BOOKS.slice(2, 4), FEATURED_BOOKS.slice(4, 6)];

const STEPS = [
    { title: 'Rate', text: 'Give the books you’ve finished a star rating, and a review if you like.' },
    { title: 'Shelve', text: 'Sort books into Read, Reading, Want to read, and Did not finish.' },
    { title: 'Match', text: 'See recommendations based on what’s on your shelf.' },
];

export const LandingPage = () => {
    usePageTitle(HOME_TITLE, { isWhole: true });

    return (
        <main className="page landing">
            <section className="hero">
                <div className="hero-text">
                    <h1>Get matcha-ed with your next book</h1>
                    <p className="muted">Rate what you’ve read, and bookmatcha will find what to read next.</p>
                    <Link to="/register" className="button button-large">Create an account</Link>
                </div>
                <div className="hero-covers">
                    {COVER_COLUMNS.map((books) => (
                        <div key={books[0].id} className="hero-column">
                            {books.map(({ id, title, author, coverUrl }) => (
                                <Link key={id} to={`/books/${id}`} className="hero-book">
                                    <BookCover
                                        src={getCover(coverUrl, 560)}
                                        fallbackSrc={coverUrl}
                                        title={title}
                                        author={author}
                                        alt={`${title} by ${author}`}
                                        width={200}
                                        height={300}
                                        loading="eager"
                                        isPlain
                                    />
                                </Link>
                            ))}
                        </div>
                    ))}
                </div>
            </section>
            <section className="steps">
                {STEPS.map((step) => (
                    <div key={step.title}>
                        <h2>{step.title}</h2>
                        <p className="muted">{step.text}</p>
                    </div>
                ))}
            </section>
        </main>
    );
};
