import { PageHeading } from '../components/PageHeading';
import { usePageTitle } from '../components/usePageTitle';
import { CONTACT_EMAIL, MINIMUM_AGE, PRIVACY_TITLE } from '../utils/pageInfo';

const Email = () => <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
const Site = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export const Privacy = () => {
    usePageTitle(PRIVACY_TITLE);

    return (
        <main className="page privacy">
            <PageHeading title={PRIVACY_TITLE}>Last updated December 31, 2026</PageHeading>
            <p>This page explains what bookmatcha saves about you, why, who can see it, and what you can ask us to do. We don’t sell your information, show ads, or use advertising trackers.</p>

            <section>
                <h2>Who we are</h2>
                <p>bookmatcha is a personal project run by Simran Nijjar in Canada, who is also its privacy officer. For anything about privacy, email <Email />.</p>
            </section>

            <section>
                <h2>What we save</h2>
                <ul>
                    <li><strong>Your account:</strong> your username, email address, and password, plus your first name, last name, and profile picture if you add them.</li>
                    <li><strong>Your reading:</strong> your shelves, ratings, reviews, reading dates and formats, and the recommendations you hide.</li>
                    <li><strong>Books you import:</strong> titles, authors, ISBNs, shelves, and dates from your file, plus ratings and reviews if you choose them. Your browser reads the file and sends us only what you chose. We never receive private notes from it.</li>
                    <li><strong>Your connections:</strong> your friends, friend requests, invite link, and the people you block.</li>
                    <li><strong>Technical records:</strong> your IP address, the page or action requested, the time, and your account number if you’re logged in.</li>
                </ul>
                <p>We get this from you and from the device you use. You need a username, email address, and password to have an account.</p>
                <p>Please don’t put sensitive details in reviews. Reviews are public.</p>
            </section>

            <section>
                <h2>Why we use it</h2>
                <p>EU and UK law asks us to give a legal reason for each use.</p>
                <ul>
                    <li><strong>To give you the service you signed up for:</strong> running your account, shelves, reviews, imports, and friends list, recommending books, and sending emails such as login codes and password resets. Legal reason: our contract with you.</li>
                    <li><strong>To help other readers find books:</strong> showing average ratings and using readers’ ratings and shelves to work out which books are similar. Legal reason: our legitimate interest in making bookmatcha useful.</li>
                    <li><strong>To keep bookmatcha safe and working:</strong> keeping logs, fixing problems, limiting repeated requests, and blocking abuse. Legal reason: our legitimate interest in protecting bookmatcha and its readers.</li>
                    <li><strong>To follow the law:</strong> answering privacy requests and valid legal demands. Legal reason: our legal obligations.</li>
                </ul>
                <p>In Canada, we rely on your consent, which you give when you create an account and choose what to add. You can withdraw it by removing that information or asking us to delete your account.</p>
                <p>Recommendations are made automatically from the books you rate, shelve, and hide. Our server can also block an IP address for a while after too many requests. </p>
            </section>

            <section>
                <h2>Who can see it</h2>
                <ul>
                    <li><strong>Everyone, even without an account:</strong> your written reviews, with your username, profile picture, rating, and the date. They can appear in search engines. If you only leave a rating, it’s public but doesn’t show it came from you.</li>
                    <li><strong>Anyone who knows your username:</strong> your profile picture.</li>
                    <li><strong>Your friends:</strong> all of your ratings and reviews, the books on your Read, Reading, Want to read, and Did not finish shelves, and your recent reading activity.</li>
                    <li><strong>Anyone with your invite link:</strong> your username and profile picture. You can reset the link at any time.</li>
                    <li><strong>Not shown to other readers:</strong> your email address, first and last name, custom shelves, the reading dates you enter, and the people you block.</li>
                </ul>
            </section>

            <section>
                <h2>Companies that help us</h2>
                <p>We share only what these companies need to do their job.</p>
                <ul>
                    <li><strong>Vercel</strong> hosts our website, and <strong>Render</strong> hosts our server. Both handle your IP address and requests.</li>
                    <li><strong>TiDB Cloud</strong>, by PingCAP, stores our database.</li>
                    <li><strong>Resend</strong> sends our emails, so it receives your email address and the emails we send you.</li>
                    <li><strong>Google Books</strong> receives book searches from our server, including the titles, authors, and ISBNs of books you import. We don’t tell Google who is searching.</li>
                    <li><strong>Google and Open Library</strong> provide fonts and book covers. Your browser loads these directly, so they receive your IP address and basic browser details. They use them under their own privacy policies.</li>
                </ul>
                <p>We may also share information if the law requires it, or if bookmatcha gets a new owner.</p>
            </section>

            <section>
                <h2>Where it’s stored</h2>
                <p>Our database is in the United States, and the companies above may handle information there and in other countries. This means your information leaves your province or country, and courts and authorities there may be able to access it under their laws.</p>
                <p>When information from the EU or UK is sent to a country without an official decision that its laws protect it well enough, we rely on standard contractual clauses in our providers’ data protection terms. Email us if you’d like a copy.</p>
            </section>

            <section>
                <h2>Cookies and browser storage</h2>
                <p>We only use cookies that are needed to log you in and keep you logged in, for up to 7 days after you log in. We also save two small notes in your browser: whether you were logged in, and the email address you signed up with until you verify it. Because these are needed for bookmatcha to work, we don’t ask for permission first.</p>
                <p>We don’t track you across other websites, so bookmatcha works the same if your browser sends a Do Not Track or Global Privacy Control signal. Google and Open Library may collect the details listed above when your browser loads fonts and covers from them.</p>
            </section>

            <section>
                <h2>How long we keep it</h2>
                <ul>
                    <li><strong>Account and reading information:</strong> until you delete it or ask us to delete your account.</li>
                    <li><strong>Books you take off your shelves:</strong> we keep the reading dates and format in case you add the book again. You can ask us to delete them.</li>
                    <li><strong>Accounts that are never verified:</strong> deleted after the verification link expires, usually within two days.</li>
                    <li><strong>The list of books from an import:</strong> about 30 days after it finishes. The books it added stay on your shelves.</li>
                    <li><strong>Server logs:</strong> about 7 days.</li>
                    <li><strong>Emails held by Resend:</strong> about 30 days.</li>
                    <li><strong>Database backups:</strong> deleted information can stay in a backup for up to 30 days.</li>
                </ul>
            </section>

            <section>
                <h2>How we protect it</h2>
                <p>Your password is hashed, so we can’t read it. Your email address, name, and profile picture are encrypted in our database. Connections to bookmatcha are encrypted, and logging in needs a code sent to your email. No website is perfectly secure. If a breach puts you at risk, we’ll tell you and the regulators as the law requires.</p>
            </section>

            <section>
                <h2>Your rights</h2>
                <p>Wherever you live, you can ask us to:</p>
                <ul>
                    <li>tell you what we have about you, how we use it, and who we shared it with</li>
                    <li>give you a copy, in a common format you can take to another service</li>
                    <li>correct it</li>
                    <li>delete it, including your whole account</li>
                    <li>stop or limit how we use it, including uses based on our legitimate interests</li>
                    <li>stop using it when you withdraw your consent, which doesn’t affect what we did before</li>
                </ul>
                <p>You can change your name, picture, shelves, and reviews on bookmatcha yourself. For everything else, email <Email />. It’s free, and we’ll answer within 30 days. We may ask you to write from your account’s email address so we know it’s you. If we can’t do what you ask, we’ll explain why. We’ll never treat you differently for using your rights.</p>
            </section>

            <section>
                <h2>Complaints</h2>
                <p>Please email us first so we can try to fix the problem. You can also complain to a regulator at any time:</p>
                <ul>
                    <li><strong>British Columbia:</strong> <Site href="https://www.oipc.bc.ca/">Office of the Information and Privacy Commissioner for BC</Site></li>
                    <li><strong>Quebec:</strong> <Site href="https://www.cai.gouv.qc.ca/">Commission d’accès à l’information</Site></li>
                    <li><strong>The rest of Canada:</strong> <Site href="https://www.priv.gc.ca/">Office of the Privacy Commissioner of Canada</Site></li>
                    <li><strong>European Union:</strong> <Site href="https://www.edpb.europa.eu/about-edpb/about-edpb/members_en">the data protection authority in your country</Site></li>
                    <li><strong>United Kingdom:</strong> <Site href="https://ico.org.uk/">Information Commissioner’s Office</Site></li>
                    <li><strong>United States:</strong> your state’s attorney general, or the <Site href="https://www.ftc.gov/">Federal Trade Commission</Site></li>
                </ul>
            </section>

            <section>
                <h2>Children</h2>
                <p>You must be {MINIMUM_AGE} or older to have a bookmatcha account. If you think someone younger has made one, please email us so we can delete it.</p>
            </section>

            <section>
                <h2>Changes</h2>
                <p>If this policy changes, we’ll update this page and the date at the top. If a change is important, we’ll tell you by email or on bookmatcha before it starts.</p>
            </section>
        </main>
    );
};
