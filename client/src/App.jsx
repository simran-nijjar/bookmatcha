import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from 'react-router';
import api from './api/api';
import { BookCredits } from './components/BookCredits';
import { Header } from './components/Header';
import { LoadingScreen } from './components/LoadingScreen';
import { RequireAuth } from './components/RequireAuth';
import { BookDetails } from './pages/BookDetails';
import { BookRecommendations } from './pages/BookRecommendations';
import { BookResults } from './pages/BookResults';
import { ForgotPassword } from './pages/ForgotPassword';
import { Friends } from './pages/Friends';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { Login } from './pages/Login';
import { Reader } from './pages/Reader';
import { Register } from './pages/Register';
import { ResetPassword } from './pages/ResetPassword';
import { UserAccount } from './pages/UserAccount';
import { UserBooks } from './pages/UserBooks';
import { VerifyEmail } from './pages/VerifyEmail';
import { VerifyEmailSent } from './pages/VerifyEmailSent';

const ScrollToTop = () => {
    const { pathname, search } = useLocation();
    const navigationType = useNavigationType();

    useEffect(() => {
        if (navigationType !== 'POP') window.scrollTo(0, 0);
    }, [pathname, search, navigationType]);

    return null;
};

const ReviewRedirect = () => <Navigate to={`/books/${useParams().bookId}`} replace />;

function App() {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [requestCount, setRequestCount] = useState(0);
    const isLoggedIn = user !== null;

    const loadUser = async () => setUser((await api.get('users/userid')).data);

    useEffect(() => {
        loadUser().catch(() => setUser(null)).finally(() => setAuthLoading(false));
    }, []);

    useEffect(() => {
        if (!isLoggedIn) return;
        api.get('friends').then(({ data }) => setRequestCount(data.received.length)).catch(() => {});
    }, [isLoggedIn]);

    const handleLogin = () => loadUser().catch(() => setUser({}));

    const handleLogout = async () => {
        try {
            await api.post('users/logout');
        } catch (error) {
            console.error('Logout failed:', error);
        } finally {
            window.location.href = '/';
        }
    };

    if (authLoading) {
        return <LoadingScreen />;
    }

    return (
        <BrowserRouter>
            <ScrollToTop />
            <Header user={user} requestCount={requestCount} onLogout={handleLogout} />
            <Routes>
                <Route path="/" element={isLoggedIn ? <Navigate to="/home" replace /> : <LandingPage />} />
                <Route path="/home" element={<HomePage isLoggedIn={isLoggedIn} />} />
                <Route path="/search" element={<BookResults />} />
                <Route path="/books/:id" element={<BookDetails isLoggedIn={isLoggedIn} />} />
                <Route element={<RequireAuth isLoggedIn={isLoggedIn} />}>
                    <Route path="/recommendations/hidden?" element={<BookRecommendations />} />
                    <Route path="/shelf/:shelfSlug?" element={<UserBooks />} />
                    <Route path="/review/:bookId" element={<ReviewRedirect />} />
                    <Route path="/friends" element={<Friends user={user} onRequestCountChange={setRequestCount} />} />
                    <Route path="/readers/:username/:tab?" element={<Reader user={user} />} />
                    <Route path="/account" element={<UserAccount user={user} onUserChange={setUser} />} />
                </Route>
                <Route path="/login" element={<Login onLogin={handleLogin} />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email-sent" element={<VerifyEmailSent />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <BookCredits />
        </BrowserRouter>
    );
}

export default App;
