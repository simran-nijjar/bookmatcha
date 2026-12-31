import api from '../api/api';

export const getErrorMessage = (error) => error.response?.data?.message || 'Something went wrong. Please try again later.';

export const FRIEND_ACTIONS = {
    accept: {
        label: 'Accept',
        loadingText: 'Accepting...',
        className: 'button',
        send: (username) => api.put(`friends/requests/${username}`),
        success: (username) => `You and ${username} are now friends.`,
    },
    decline: {
        label: 'Decline',
        loadingText: 'Declining...',
        send: (username) => api.delete(`friends/requests/${username}`),
        success: (username) => `You declined ${username}’s request.`,
    },
    cancel: {
        label: 'Cancel',
        loadingText: 'Cancelling...',
        send: (username) => api.delete(`friends/requests/${username}`),
        success: (username) => `Your request to ${username} was cancelled.`,
    },
    remove: {
        label: 'Remove',
        loadingText: 'Removing...',
        question: (username) => `Remove ${username} from your friends? You’ll no longer see each other’s shelves.`,
        send: (username) => api.delete(`friends/${username}`),
        success: (username) => `${username} is no longer your friend.`,
    },
    block: {
        label: 'Block',
        loadingText: 'Blocking...',
        className: 'text-button text-button-danger',
        question: (username) => `Block ${username}? They won’t be able to see your shelves or send you requests. Reviews you post on book pages are still public.`,
        send: (username) => api.post('blocks', { username }),
        success: (username) => `${username} is blocked.`,
    },
    unblock: {
        label: 'Unblock',
        loadingText: 'Unblocking...',
        send: (username) => api.delete(`blocks/${username}`),
        success: (username) => `${username} is no longer blocked.`,
    },
};
