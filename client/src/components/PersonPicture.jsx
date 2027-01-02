import { getPictureUrl } from '../utils/pictures';
import { ProfilePicture } from './ProfilePicture';

export const PersonPicture = ({ username, picture }) => (
    <span className="friend-initial" aria-hidden="true"><ProfilePicture src={getPictureUrl(`readers/${username}/picture`, picture)} name={username} /></span>
);
