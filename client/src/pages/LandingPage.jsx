import { Link } from 'react-router';
import { DrawnCover } from '../components/BookCover';
import { usePageTitle } from '../components/usePageTitle';

const COVER_COLUMNS = [
    [{ title: 'Low Orbit Gardens', author: 'Dara Quill', styleIndex: 1 }, { title: 'What the Orchard Kept', author: 'Lio Fenn', styleIndex: 8 }],
    [{ title: 'The Ninth Lantern', author: 'Suri Malkovan', styleIndex: 4 }, { title: 'Tidewright', author: 'Edda Roux', styleIndex: 7 }],
    [{ title: 'Greenglass', author: 'Pia Lindqvist', styleIndex: 11 }, { title: 'Ordinary Thunder', author: 'Cal Brisbois', styleIndex: 5 }],
];

const STEPS = [
    { title: 'Rate', text: 'Give the books you’ve finished a star rating, and a review if you like.' },
    { title: 'Shelve', text: 'Sort books into Read, Reading, Want to read, and Did not finish.' },
    { title: 'Match', text: 'See recommendations based on what’s on your shelf.' },
];

export const LandingPage = () => {
    usePageTitle();

    return (
        <main className="page landing">
            <section className="hero">
                <div className="hero-text">
                    <h1>Get matcha-ed with your next book</h1>
                    <p className="muted">Rate what you’ve read, and bookmatcha will find what to read next.</p>
                    <Link to="/register" className="button button-large">Create an account</Link>
                </div>
                <div className="hero-covers" aria-hidden="true">
                    {COVER_COLUMNS.map((covers) => (
                        <div key={covers[0].title} className="hero-column">
                            {covers.map((cover) => <DrawnCover key={cover.title} {...cover} />)}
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
