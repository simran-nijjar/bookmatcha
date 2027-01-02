import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from 'react-router';
import api from './api/api';
import { BookCredits } from './components/BookCredits';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ImportNotice } from './components/ImportNotice';
import { LoadingScreen } from './components/LoadingScreen';
import { PageHead } from './components/PageHead';
import { RequireAuth } from './components/RequireAuth';
import { isActive, useBookImport } from './components/useBookImport';
import { BookDetails } from './pages/BookDetails';
import { BookRecommendations } from './pages/BookRecommendations';
import { BookResults } from './pages/BookResults';
import { ForgotPassword } from './pages/ForgotPassword';
import { Friends } from './pages/Friends';
import { HomePage } from './pages/HomePage';
import { ImportBooks } from './pages/ImportBooks';
import { Invite } from './pages/Invite';
import { LandingPage } from './pages/LandingPage';
import { Login } from './pages/Login';
import { NotFound } from './pages/NotFound';
import { Privacy } from './pages/Privacy';
import { Reader } from './pages/Reader';
import { Register } from './pages/Register';
import { ResetPassword } from './pages/ResetPassword';
import { SimilarBooks } from './pages/SimilarBooks';
import { UserAccount } from './pages/UserAccount';
import { UserBooks } from './pages/UserBooks';
import { VerifyEmail } from './pages/VerifyEmail';
import { VerifyEmailSent } from './pages/VerifyEmailSent';
import { rememberLogin } from './utils/pageData';

const ScrollToTop = () => {
    const { key, state } = useLocation();
    const navigationType = useNavigationType();

    useEffect(() => {
        if (navigationType !== 'POP' && !state?.keepScroll) window.scrollTo(0, 0);
    }, [key, navigationType, state]);

    return null;
};

const ReviewRedirect = () => <Navigate to={`/books/${useParams().bookId}`} replace />;

export function AppContent({ pageData = null }) {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [requestCount, setRequestCount] = useState(0);
    const [newFriendCount, setNewFriendCount] = useState(0);
    const isLoggedIn = user !== null;

    const loadUser = async () => {
        const { data } = await api.get('users/userid', { params: { optional: 1 } });
        setUser(data);
        rememberLogin(data !== null);
    };
    const { pathname } = useLocation();
    const initialPage = pageData?.path === pathname ? pageData.page : null;

    useEffect(() => {
        loadUser().catch((error) => {
            setUser(null);
            if (error.response?.status === 401) rememberLogin(false);
        }).finally(() => setAuthLoading(false));
    }, []);

    const newsVersion = useRef(0);

    const showFriendNews = useCallback((requests, newFriends) => {
        newsVersion.current += 1;
        setRequestCount(requests);
        setNewFriendCount(newFriends);
    }, []);

    const loadFriendNews = useCallback(() => {
        const version = newsVersion.current;
        api.get('friends', { params: { summary: 1 } }).then(({ data }) => {
            if (version === newsVersion.current) showFriendNews(data.received.length, data.newFriends?.length ?? 0);
        }).catch(() => {});
    }, [showFriendNews]);

    useEffect(() => {
        if (isLoggedIn) loadFriendNews();
    }, [isLoggedIn, loadFriendNews]);

    const rememberFriendCards = useCallback((friendCards) => setUser((current) => current && { ...current, friendCards }), []);

    const bookImport = useBookImport(isLoggedIn);

    const handleLogin = () => loadUser().catch(() => setUser({}));

    const handleLogout = async () => {
        rememberLogin(false);
        try {
            await api.post('users/logout');
        } catch (error) {
            console.error('Logout failed:', error);
        } finally {
            window.location.href = '/';
        }
    };

    if (authLoading && !pageData) {
        return <LoadingScreen />;
    }

    return (
        <div className="site">
            <ScrollToTop />
            <PageHead />
            <Header user={user} requestCount={requestCount} newFriendCount={newFriendCount} onLogout={handleLogout} />
            <ImportNotice {...bookImport} />
            <Routes>
                <Route path="/" element={isLoggedIn ? <Navigate to="/home" replace /> : <LandingPage />} />
                <Route path="/home" element={<HomePage isLoggedIn={isLoggedIn} friendCards={user?.friendCards} onFriendCardsChange={rememberFriendCards} />} />
                <Route path="/search" element={<BookResults />} />
                <Route path="/books/:id" element={<BookDetails isLoggedIn={isLoggedIn} initialPage={initialPage} />} />
                <Route path="/books/:id/similar" element={<SimilarBooks initialPage={initialPage} />} />
                <Route element={<RequireAuth isLoggedIn={isLoggedIn} isLoading={authLoading} />}>
                    <Route path="/recommendations/hidden?" element={<BookRecommendations />} />
                    <Route path="/shelf/:shelfSlug?" element={<UserBooks isImporting={isActive(bookImport.bookImport)} />} />
                    <Route path="/import" element={<ImportBooks {...bookImport} />} />
                    <Route path="/review/:bookId" element={<ReviewRedirect />} />
                    <Route path="/friends" element={<Friends user={user} onNewsChange={showFriendNews} />} />
                    <Route path="/readers/:username/:tab?" element={<Reader user={user} />} />
                    <Route path="/account" element={<UserAccount user={user} onUserChange={setUser} />} />
                </Route>
                <Route path="/invite/:code" element={<Invite user={user} isAuthLoading={authLoading} initialPage={initialPage} onFriendAdded={loadFriendNews} />} />
                <Route path="/login" element={<Login onLogin={handleLogin} />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify-email-sent" element={<VerifyEmailSent />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="*" element={<NotFound />} />
            </Routes>
            <BookCredits />
            <Footer />
        </div>
    );
}

const App = ({ pageData }) => <BrowserRouter><AppContent pageData={pageData} /></BrowserRouter>;

export default App;
