export const getCover = (link, width) => {
    if (!link) return '';
    const cover = link.replace(/^http:/, 'https:').replace(/&edge=curl/, '');
    return /^https:\/\/books\.google\.[a-z.]+\/books\/(content|publisher)/.test(cover) ? `${cover}&fife=w${width}` : cover;
};
